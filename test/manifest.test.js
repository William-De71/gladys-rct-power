import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

import { TRIGGERS, SCENE_ACTIONS, CONNECTION, ISLAND, STATE_KEYS } from '../src/events.js';
import { ACTIONS } from '../src/app.js';
import { WIDGETS } from '../src/widgets.js';
import { AUTO_LANGUAGE, READING_INTERVALS, DEFAULT_READING_INTERVAL } from '../src/config.js';
import { LANGUAGES } from '../src/i18n.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const manifest = read('../gladys-assistant-integration.json');
const pkg = read('../package.json');
const byKey = (list) => new Map(list.map((entry) => [entry.key, entry]));
const values = (field) => field.options.map((option) => option.value);
const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const REPO = 'William-De71/gladys-rct-power';

test('a device integration, in lockstep with package.json, at 0.x until 1.0.0 is decided', () => {
  assert.equal(manifest.type, 'device');
  assert.equal(manifest.name, 'RCT Power');
  assert.equal(manifest.version, pkg.version);
  assert.match(pkg.version, /^0\./);
  assert.equal(manifest.docker_image, `ghcr.io/william-de71/gladys-rct-power:${pkg.version}`);
  assert.equal(manifest.cover_image, `https://raw.githubusercontent.com/${REPO}/main/cover.jpg`);
  assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(pkg.name, 'gladys-rct-power');
  // The protocol is written from the document: no other runtime dependency.
  assert.deepEqual(Object.keys(pkg.dependencies), ['@gladysassistant/integration-sdk']);
});

test('local transport, no permission: the inverter is reached at the typed address', () => {
  assert.deepEqual(manifest.transports, ['local']);
  for (const key of ['network_discovery', 'location', 'network_wake', 'containers', 'webhooks'])
    assert.equal(manifest[key], undefined, key);
  assert.doesNotMatch(source('../src/app.js'), /scanNetwork|publishTransports|GLADYS_PREFER_LOCAL/);
  // Only the client opens sockets; nothing talks HTTP.
  for (const file of [
    'app',
    'device',
    'events',
    'widgets',
    'inverter',
    'objects',
    'protocol',
    'state',
    'config',
    'i18n',
  ]) {
    assert.doesNotMatch(source(`../src/${file}.js`), /fetch\(|node:https?|node:net/, file);
  }
});

test('read only: no write command is ever built', () => {
  for (const file of ['app', 'rct-client']) {
    assert.doesNotMatch(source(`../src/${file}.js`), /COMMANDS\.(LONG_)?WRITE|encodeFrame/, file);
  }
  assert.match(source('../src/app.js'), /Read-only feature/);
  assert.match(byKey(manifest.config_schema).get('intro').description.en, /It only reads/);
});

test('Gladys 5.3.0, the energy shelf, keywords; no countries', () => {
  assert.equal(manifest.gladys_version, '>=5.3.0');
  assert.deepEqual(manifest.categories, ['energy']);
  const keywords = manifest.keywords.map((keyword) => keyword.trim().toLowerCase());
  assert.ok(keywords.length >= 1 && keywords.length <= 10);
  keywords.forEach((keyword) => assert.ok(keyword.length >= 2 && keyword.length <= 30, keyword));
  assert.equal(new Set(keywords).size, keywords.length);
  assert.equal(manifest.countries, undefined);
});

test('declares exactly the scene triggers, actions and widgets the code handles', () => {
  const app = source('../src/app.js');
  assert.deepEqual(
    manifest.scene_triggers.map((t) => t.key),
    Object.values(TRIGGERS),
  );
  assert.deepEqual(
    manifest.scene_actions.map((a) => a.key),
    Object.values(SCENE_ACTIONS),
  );
  assert.deepEqual(
    manifest.widgets.map((w) => w.key),
    Object.values(WIDGETS),
  );
  for (const key of Object.keys(WIDGETS))
    assert.match(app, new RegExp(`onWidgetGet\\(WIDGETS\\.${key}`), key);
  assert.doesNotMatch(app, /onWidgetAction/, 'no widget button');
  for (const key of Object.keys(SCENE_ACTIONS))
    assert.match(app, new RegExp(`SCENE_ACTIONS\\.${key}`), key);
  assert.deepEqual(
    manifest.actions.map((a) => a.key),
    Object.values(ACTIONS),
  );
  for (const key of Object.keys(ACTIONS))
    assert.match(app, new RegExp(`onAction\\(ACTIONS\\.${key}`), key);
  for (const trigger of manifest.scene_triggers) {
    const variables = trigger.variables.map((v) => v.key);
    assert.deepEqual(variables.slice(0, 2), ['device', 'inverter'], trigger.key);
    for (const field of trigger.fields) {
      assert.ok(variables.includes(field.key), `${trigger.key}.${field.key}`);
      assert.ok(!field.required, `${trigger.key}: empty = every one`);
      if (field.key === 'device') assert.equal(field.source, 'devices');
    }
  }
  const triggers = byKey(manifest.scene_triggers);
  const option = (trigger, field) => values(byKey(triggers.get(trigger).fields).get(field));
  assert.deepEqual(option('connection_changed', 'state'), Object.values(CONNECTION));
  assert.deepEqual(option('island_mode_changed', 'mode'), Object.values(ISLAND));
  assert.deepEqual(option('inverter_state_changed', 'state'), STATE_KEYS);
});

test('the scene action and the configuration mirror the code', () => {
  const action = byKey(manifest.scene_actions).get('read_values');
  assert.deepEqual(
    action.fields.map((f) => [f.key, f.source, f.required]),
    [['device', 'devices', false]],
  );
  assert.deepEqual(
    action.outputs.map((o) => o.key),
    [
      'answered',
      'solar_power_w',
      'house_power_w',
      'grid_power_w',
      'battery_level',
      'battery_power_w',
      'solar_today_kwh',
      'house_today_kwh',
      'grid_import_today_kwh',
      'grid_export_today_kwh',
      'self_sufficiency_percent',
      'state',
      'faults',
      'summary',
    ],
  );
  const config = byKey(manifest.config_schema);
  assert.equal(config.get('inverters').type, 'string');
  assert.equal(config.get('inverters').required, true);
  assert.deepEqual(values(config.get('reading_interval')), READING_INTERVALS.map(String));
  assert.equal(config.get('reading_interval').default, String(DEFAULT_READING_INTERVAL));
  assert.deepEqual(values(config.get('language')), [AUTO_LANGUAGE, ...LANGUAGES]);
  assert.ok(config.get('intro').links.every((link) => link.url.startsWith('https://')));
  for (const widget of manifest.widgets) {
    assert.deepEqual(
      widget.settings.map((s) => [s.key, s.source, s.required]),
      [['inverter', 'devices', false]],
    );
  }
});

test('limits of the store: counts, timeouts, sizes', () => {
  assert.ok(manifest.widgets.length >= 1 && manifest.widgets.length <= 5);
  for (const trigger of manifest.scene_triggers) {
    assert.ok((trigger.fields ?? []).length <= 10 && trigger.variables.length <= 20, trigger.key);
  }
  for (const action of [...manifest.scene_actions, ...manifest.actions]) {
    assert.ok(action.timeout_seconds >= 5 && action.timeout_seconds <= 120, action.key);
  }
  const size = statSync(new URL('../gladys-assistant-integration.json', import.meta.url)).size;
  assert.ok(size < 100 * 1024, `${size} bytes`);
  const cover = readFileSync(new URL('../cover.jpg', import.meta.url));
  assert.ok(cover.length < 150 * 1024, `cover.jpg: ${cover.length} bytes`);
  assert.equal(cover.readUInt16BE(0), 0xffd8, 'cover.jpg is a JPEG');
});
