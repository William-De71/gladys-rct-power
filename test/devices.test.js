// The device Gladys receives: the rules of the core the fake Gladys does not
// check (min / max / read_only / has_feedback everywhere, known category /
// type / unit, no poll), the features that depend on the installation, and
// the states with the signs and units Gladys expects.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { buildDevice, buildStates, FEATURE_KEYS } from '../src/device.js';
import { createModel, identityOf, readings } from '../src/inverter.js';
import { noonValues, SERIAL } from './helpers/inverter.js';

const gladys = {
  externalIds: (type, id) => ({
    device: `ext:t:${type}:${id}`,
    feature: (key) => `ext:t:${type}:${id}:${key}`,
  }),
};
const where = { host: '192.168.1.50', port: 8899 };
const model = (values = noonValues()) => {
  const identity = identityOf(values, where);
  return createModel({
    key: `ext:t:inverter:${identity.id}`,
    ...identity,
    ...where,
    values,
    liveAt: 1,
  });
};
const keysOf = (device) => device.features.map((f) => f.external_id.split(':').at(-1));
const statesOf = (m, language = 'en') =>
  Object.fromEntries(
    buildStates(gladys, m, language).map((s) => [
      s.device_feature_external_id.split(':').at(-1),
      s.text ?? s.state,
    ]),
  );

test('identity: serial number as id, name of the inverter, battery and strings', () => {
  const identity = identityOf(noonValues(), where);
  assert.deepEqual(identity, {
    id: SERIAL.toLowerCase(),
    serial: SERIAL,
    name: 'Garage',
    firmware: 'RCT-6058',
    hasBattery: true,
    stringA: true,
    stringB: true,
  });
  const bare = identityOf(
    {
      inverter_sn: '0066A2440001',
      'battery.bms_sn': '',
      'power_mng.n_batteries': 0,
      'dc_conv.dc_conv_struct[1].enabled': false,
    },
    where,
  );
  assert.equal(bare.name, 'RCT Power 0066A2440001');
  assert.equal(bare.hasBattery, false);
  assert.equal(bare.stringB, false);
  assert.equal(identityOf({}, where).id, '192.168.1.50-8899');
});

test('every feature: known category, type and unit, bounds and flags, read-only, no poll', () => {
  const device = buildDevice(gladys, model(), 'fr');
  assert.equal(device.should_poll, false);
  assert.equal(device.poll_frequency, undefined);
  assert.equal(device.external_id, `ext:t:inverter:${SERIAL.toLowerCase()}`);
  const categories = Object.values(DEVICE_FEATURE_CATEGORIES);
  const types = Object.values(DEVICE_FEATURE_TYPES).flatMap((group) => Object.values(group));
  const units = Object.values(DEVICE_FEATURE_UNITS);
  assert.deepEqual(keysOf(device), FEATURE_KEYS);
  for (const feature of device.features) {
    assert.ok(categories.includes(feature.category), feature.category);
    assert.ok(types.includes(feature.type), feature.type);
    if (feature.unit) assert.ok(units.includes(feature.unit), feature.unit);
    for (const key of ['min', 'max', 'read_only', 'has_feedback'])
      assert.notEqual(feature[key], undefined, `${feature.external_id}.${key}`);
    assert.ok(feature.min <= feature.max, feature.external_id);
    assert.equal(feature.read_only, true);
    assert.ok(feature.name.startsWith('Garage – '), feature.name);
  }
  // Only the grid indexes and the production index count as energy: the
  // house consumption never is an energy-sensor index (no double counting).
  assert.ok(!device.features.some((f) => f.category === 'energy-sensor' && f.type === 'index'));
  // A grid power is signed.
  const grid = device.features.find((f) => f.external_id.endsWith(':grid_power'));
  assert.equal(grid.min, -grid.max);
});

test('one string and no battery: only the features the installation has', () => {
  const values = {
    ...noonValues(),
    'battery.bms_sn': '',
    'power_mng.n_batteries': 0,
    'dc_conv.dc_conv_struct[1].enabled': false,
  };
  const keys = keysOf(buildDevice(gladys, model(values)));
  assert.ok(!keys.some((key) => key.startsWith('battery_')), keys.join());
  assert.ok(!keys.includes('solar_power_a') && !keys.includes('solar_power_b'));
  assert.ok(keys.includes('solar_power'));
  // The second string is not counted when it is not connected.
  const states = statesOf(model(values));
  assert.equal(states.solar_power, 2413);
  assert.equal(states.solar_today, 9.12);
});

test('states: signs, kWh, percent, texts in the language', () => {
  assert.deepEqual(statesOf(model(), 'fr'), {
    status: 'Injection',
    faults: 'Aucun',
    solar_power: 4286,
    solar_power_a: 2413,
    solar_power_b: 1873,
    house_power: 812,
    grid_power: -1531,
    battery_level: 76.4,
    battery_charge_power: 1104,
    battery_discharge_power: 0,
    battery_status: 'En charge',
    solar_today: 16.15,
    house_today: 6.24,
    solar_index: 32246.912,
    grid_import_index: 6789.012,
    grid_export_index: 15678.901,
    battery_charge_index: 5123.456,
    battery_discharge_index: 4876.543,
    heat_sink_temperature: 41.3,
    battery_temperature: 23.4,
  });
});

test('readings: self-sufficiency, self-consumption, faults and island', () => {
  const m = model({
    ...noonValues(),
    'fault[0].flt': 1 << 25,
    'fault[2].flt': 1 << 26,
    'prim_sm.island_flag': 1,
    'prim_sm.state': 11,
    'battery.bat_status': (1 << 3) | (1 << 10),
  });
  const r = readings(m);
  assert.equal(r.autarky, 77);
  assert.equal(r.selfConsumption, 58);
  assert.deepEqual(r.faults, [25, 90]);
  assert.equal(r.island, true);
  assert.equal(r.state, 'battery_passive');
  assert.equal(r.batteryStatus, 'calibrating');
  assert.equal(
    statesOf(m).faults,
    '25: Insulation is too small or not plausible; 90: Inverter is disconnected from the household grid',
  );
  assert.equal(readings(model({ inverter_sn: SERIAL })).faults, null);
});

test('values out of the bounds are clamped, unknown values are left out', () => {
  const m = model({ ...noonValues(), 'battery.soc': 1.2, 'g_sync.p_ac_load_sum_lp': -15 });
  const states = statesOf(m);
  assert.equal(states.battery_level, 100);
  assert.equal(states.house_power, 0);
  const empty = model({ inverter_sn: SERIAL, 'battery.bms_sn': 'X' });
  assert.deepEqual(statesOf(empty), {});
});
