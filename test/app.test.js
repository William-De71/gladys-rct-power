// The whole integration against the fake Gladys of the SDK and the fake
// inverter on 127.0.0.1 (test/helpers/inverter.js): discovery, device and
// states, the reading schedule, the triggers, a lost inverter, the scene
// action, the configuration button, the widgets, the state file.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import { createApp, ENERGY_EVERY_MS, LOST_AFTER_FAILURES, RETRY_MS } from '../src/app.js';
import { createRctClient } from '../src/rct-client.js';
import { startFakeInverter, SERIAL } from './helpers/inverter.js';

const T0 = Date.parse('2026-12-05T12:00:00Z');
const EXT = `ext:test-integration:inverter:${SERIAL.toLowerCase()}`;

async function start({ config = {}, created = true, statePath = null, fake: given = null } = {}) {
  const fake = given ?? (await startFakeInverter());
  const clock = { now: T0 };
  const gladys = createFakeGladys({
    config: { language: 'en', inverters: `127.0.0.1:${fake.port}`, ...config },
  });
  const app = createApp(gladys, {
    client: createRctClient({ readTimeoutMs: 150, connectTimeoutMs: 1000 }),
    now: () => clock.now,
    statePath,
    tickMs: 0,
    timezone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.idle();
  if (created) {
    for (const device of gladys.fake.discoveredDevices) await gladys.fake.deviceCreated(device);
    await app.idle();
  }
  const advance = async (ms) => {
    clock.now += ms;
    await app.tick();
    await app.idle();
  };
  const state = (key) => gladys.fake.lastState(`${EXT}:${key}`);
  const events = (key) => gladys.fake.sceneEvents.filter((e) => e.key === key).map((e) => e.data);
  const close = () => fake.close();
  return { gladys, app, fake, clock, advance, state, events, close };
}

test('the typed address becomes one device keyed by the serial number', async () => {
  const { gladys, close } = await start({ created: false });
  try {
    const [device] = gladys.fake.discoveredDevices;
    assert.equal(gladys.fake.discoveredDevices.length, 1);
    assert.equal(device.external_id, EXT);
    assert.equal(device.name, 'Garage');
    assert.equal(device.should_poll, false);
    assert.deepEqual(device.params.slice(0, 2), [
      { name: 'RCT_HOST', value: '127.0.0.1' },
      { name: 'RCT_PORT', value: String(gladys.config.inverters.split(':')[1]) },
    ]);
    assert.equal(device.features.length, 20);
    // Nothing is published for a device not created yet.
    assert.equal(gladys.fake.states.length, 0);
    assert.equal(gladys.fake.connectionStatus.connected, true);
    assert.match(gladys.fake.connectionStatus.message.en, /1 of 1 inverter/);
  } finally {
    await close();
  }
});

test('created: every state at once, then the live values each interval, energy every 5 min', async () => {
  const { gladys, fake, advance, state, close } = await start();
  try {
    assert.equal(state('status'), 'Feed-in');
    assert.equal(state('solar_power'), 4286);
    assert.equal(state('grid_power'), -1531);
    assert.equal(state('battery_level'), 76.4);
    assert.equal(state('grid_export_index'), 15678.901);

    fake.requests.length = 0;
    fake.values['g_sync.p_ac_load_sum_lp'] = 2500;
    fake.values['energy.e_load_day'] = 7000;
    await advance(10 * 1000); // not due yet (30 s by default)
    assert.equal(fake.requests.length, 0);
    await advance(20 * 1000);
    assert.equal(state('house_power'), 2500);
    assert.ok(!fake.requests.includes('energy.e_load_day'));
    assert.equal(state('house_today'), 6.24);
    await advance(ENERGY_EVERY_MS);
    assert.equal(state('house_today'), 7);
    // Unchanged values are not published again.
    const before = gladys.fake.states.length;
    await advance(30 * 1000);
    assert.equal(gladys.fake.states.length, before);
  } finally {
    await close();
  }
});

test('the reading interval of the configuration is followed', async () => {
  const { fake, advance, close } = await start({ config: { reading_interval: '10' } });
  try {
    fake.requests.length = 0;
    await advance(10 * 1000);
    assert.ok(fake.requests.includes('battery.soc'));
  } finally {
    await close();
  }
});

test('triggers: state, faults raised and cleared, island mode; not at the first reading', async () => {
  const { fake, advance, events, state, close } = await start({
    fake: await startFakeInverter(),
  });
  try {
    assert.equal(events('inverter_state_changed').length, 0);
    fake.values['prim_sm.state'] = 11;
    fake.values['prim_sm.island_flag'] = 1;
    fake.values['fault[0].flt'] = 1 << 25;
    await advance(30 * 1000);
    assert.deepEqual(events('inverter_state_changed'), [
      {
        device: EXT,
        inverter: 'Garage',
        state: 'battery_passive',
        previous_state: 'feed_in',
        state_label: 'Battery passive (off grid)',
      },
    ]);
    assert.deepEqual(events('island_mode_changed'), [
      { device: EXT, inverter: 'Garage', mode: 'started' },
    ]);
    assert.deepEqual(events('fault_raised'), [
      {
        device: EXT,
        inverter: 'Garage',
        fault_index: 25,
        fault_text: 'Insulation is too small or not plausible',
      },
    ]);
    assert.equal(state('faults'), '25: Insulation is too small or not plausible');

    fake.values['fault[0].flt'] = 0;
    fake.values['prim_sm.island_flag'] = 0;
    await advance(30 * 1000);
    assert.equal(events('fault_cleared')[0].fault_index, 25);
    assert.equal(events('island_mode_changed')[1].mode, 'ended');
    assert.equal(state('faults'), 'None');
  } finally {
    await close();
  }
});

test('an inverter that stops answering: lost after three readings, then back', async () => {
  const { gladys, fake, advance, events, close } = await start();
  try {
    fake.down = true;
    for (let i = 0; i < LOST_AFTER_FAILURES; i += 1) await advance(RETRY_MS);
    assert.equal(events('connection_changed').length, 1);
    assert.equal(events('connection_changed')[0].state, 'lost');
    assert.equal(gladys.fake.connectionStatus.connected, false);
    // No second "lost" while it stays away.
    await advance(RETRY_MS);
    assert.equal(events('connection_changed').length, 1);
    const widget = await gladys.fake.widgetGet('live', { language: 'fr' });
    assert.ok(
      widget.data.content.components.some(
        (c) => c.type === 'status' && c.items.some((i) => i.value === 'Pas de réponse'),
      ),
    );
    fake.down = false;
    await advance(RETRY_MS);
    assert.deepEqual(
      events('connection_changed').map((e) => e.state),
      ['lost', 'back'],
    );
    assert.equal(gladys.fake.connectionStatus.connected, true);
  } finally {
    await close();
  }
});

test('read_values: a fresh reading, the declared outputs only', async () => {
  const { gladys, fake, close } = await start();
  try {
    fake.values['battery.soc'] = 0.5;
    const ack = await gladys.fake.sceneAction('read_values', {});
    assert.equal(ack.success, true);
    assert.deepEqual(ack.data.outputs, {
      answered: true,
      solar_power_w: 4286,
      house_power_w: 812,
      grid_power_w: -1531,
      battery_level: 50,
      battery_power_w: -1104,
      solar_today_kwh: 16.15,
      house_today_kwh: 6.24,
      grid_import_today_kwh: 1.45,
      grid_export_today_kwh: 6.81,
      self_sufficiency_percent: 77,
      state: 'Feed-in',
      faults: 'None',
      summary: 'Solar 4.3 kW, house 0.8 kW, grid -1.5 kW, battery 50 %.',
    });
    const unknown = await gladys.fake.sceneAction('read_values', { device: 'ext:nope' });
    assert.equal(unknown.success, false);
  } finally {
    await close();
  }
});

test('Test the connection: one line per inverter, and the unreachable addresses', async () => {
  const { gladys, close } = await start({ config: { inverters: '' } });
  const empty = await gladys.fake.action('test_connection');
  assert.match(empty.data.message?.en ?? JSON.stringify(empty.data), /No inverter configured/);
  await close();

  const run = await start();
  try {
    await run.gladys.fake.configUpdated({
      ...run.gladys.config,
      inverters: `${run.gladys.config.inverters}, 127.0.0.1:1`,
    });
    await run.app.idle();
    const ack = await run.gladys.fake.action('test_connection');
    const text = JSON.stringify(ack.data);
    assert.match(text, /Garage \(127\.0\.0\.1:\d+\): serial 0046A2440123, firmware RCT-6058/);
    assert.match(text, /127\.0\.0\.1:1: no answer/);
    assert.match(text, /n° de série 0046A2440123/);
  } finally {
    await run.close();
  }
});

test('widgets: valid contents in every language, an empty one without inverter', async () => {
  const { gladys, close } = await start();
  try {
    for (const key of ['live', 'today']) {
      for (const language of ['en', 'fr', 'de', 'es']) {
        const ack = await gladys.fake.widgetGet(key, { language, settings: { inverter: EXT } });
        assert.equal(ack.success, true, `${key} ${language}`);
        assert.deepEqual(validateWidgetContent(ack.data.content), [], `${key} ${language}`);
      }
    }
    const live = (await gladys.fake.widgetGet('live', { language: 'de' })).data.content;
    assert.deepEqual(
      live.components.filter((c) => c.type === 'value').map((c) => [c.label, c.value, c.unit]),
      [
        ['Solar', 4.3, 'kW'],
        ['Haus', 812, 'W'],
        ['Einspeisung', 1.5, 'kW'],
        ['Batterie', 76, '%'],
        ['Laden', 1.1, 'kW'],
      ],
    );
    const today = (await gladys.fake.widgetGet('today', { language: 'fr' })).data.content;
    assert.deepEqual(
      today.components.filter((c) => c.type === 'value').map((c) => [c.label, c.value]),
      [
        ['Solaire', 16.2],
        ['Maison', 6.2],
        ['Soutiré', 1.5],
        ['Injecté', 6.8],
        ['Autonomie', 77],
        ['Autoconso', 58],
      ],
    );
  } finally {
    await close();
  }
  const none = await start({ config: { inverters: '' } });
  try {
    const ack = await none.gladys.fake.widgetGet('live', { language: 'es' });
    assert.match(ack.data.content.components[0].text, /Todavía no hay ningún inversor/);
  } finally {
    await none.close();
  }
});

test('a known inverter that does not answer at start-up keeps its device (state file)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rct-'));
  const statePath = join(dir, 'state.json');
  const first = await start({ statePath });
  const port = first.fake.port;
  first.gladys.fake.shutdown?.('SIGTERM');
  await first.app.idle();
  first.app.stop();
  first.app.state.save();
  assert.equal(statSync(statePath).mode & 0o777, 0o600);
  first.fake.down = true;
  try {
    const gladys = createFakeGladys({
      config: { language: 'en', inverters: `127.0.0.1:${port}` },
    });
    const app = createApp(gladys, {
      client: createRctClient({ readTimeoutMs: 100, connectTimeoutMs: 500 }),
      statePath,
      tickMs: 0,
    });
    await gladys.connect();
    await app.idle();
    assert.equal(gladys.fake.discoveredDevices[0].external_id, EXT);
    assert.equal(gladys.fake.discoveredDevices[0].features.length, 20);
    assert.equal(gladys.fake.connectionStatus.connected, false);
    app.stop();
  } finally {
    await first.close();
  }
});

test('features are read only, and no address means no device and a clear status', async () => {
  const { gladys, close } = await start();
  try {
    const [device] = gladys.fake.devices;
    const ack = await gladys.fake.setValue(device, device.features[2], 1);
    assert.equal(ack.success, false);
  } finally {
    await close();
  }
  const none = await start({ config: { inverters: '' } });
  try {
    assert.equal(none.gladys.fake.discoveredDevices.length, 0);
    assert.match(none.gladys.fake.connectionStatus.message.fr, /Aucun onduleur configuré/);
  } finally {
    await none.close();
  }
});
