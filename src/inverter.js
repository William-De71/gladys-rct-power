// -----------------------------------------------------------------------------
// The model of an inverter: the raw values read (objects.js names) and what
// Gladys shows, derived from them.
//
// Signs and scales of the protocol:
//   - g_sync.p_acc_lp, battery power: positive while discharging;
//   - g_sync.p_ac_grid_sum_lp, grid power: positive while drawing from the
//     grid, negative while feeding in (the sign Gladys expects);
//   - energy.e_grid_feed_*: counted negative by the inverter, shown positive;
//   - battery.soc, battery.soh and the SOC targets: 0..1, shown in percent;
//   - energies in Wh, shown in kWh.
// -----------------------------------------------------------------------------

import { inverterState, activeFaults, batteryStatus } from './objects.js';

/**
 * @description A new model.
 * @param {object} fields - `{ key, id, name, host, port }` and more.
 * @returns {object} The model.
 */
function createModel(fields) {
  return {
    key: null,
    id: null,
    name: null,
    host: null,
    port: null,
    firmware: null,
    hasBattery: false,
    stringA: true,
    stringB: false,
    values: {},
    liveAt: null,
    energyAt: null,
    identityAt: null,
    connected: false,
    everConnected: false,
    failures: 0,
    lostFired: false,
    error: null,
    // What the last reading showed, for the scene triggers.
    seen: { state: null, faults: null, island: null },
    ...fields,
  };
}

const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const round = (value, digits = 0) =>
  value === null ? null : Math.round(value * 10 ** digits) / 10 ** digits;
const sum = (...values) => {
  const known = values.map(num).filter((value) => value !== null);
  return known.length === 0 ? null : known.reduce((a, b) => a + b, 0);
};
const kwh = (wh) => (num(wh) === null ? null : round(Math.abs(wh) / 1000, 3));
const percent = (ratio) => (num(ratio) === null ? null : round(ratio * 100, 1));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * @description The identity read from the identity objects.
 * @param {object} values - Raw values.
 * @param {{host: string, port: number}} where - The address.
 * @returns {{ id: string, serial: string, name: string, firmware: string|null,
 *   hasBattery: boolean, stringA: boolean, stringB: boolean }} The identity.
 */
function identityOf(values, where) {
  const serial = String(values.inverter_sn ?? '').trim();
  const id = (serial || `${where.host}-${where.port}`).toLowerCase().replace(/[^a-z0-9._-]/g, '-');
  const bms = String(values['battery.bms_sn'] ?? '').trim();
  const batteries = num(values['power_mng.n_batteries']) ?? 0;
  return {
    id,
    serial,
    name: String(values.android_description ?? '').trim() || `RCT Power ${serial || where.host}`,
    firmware: String(values.svnversion ?? '').trim() || null,
    hasBattery: (bms !== '' && !/^0+$/.test(bms)) || batteries > 0,
    stringA: values['dc_conv.dc_conv_struct[0].enabled'] !== false,
    stringB: values['dc_conv.dc_conv_struct[1].enabled'] === true,
  };
}

/**
 * @description What Gladys shows of an inverter.
 * @param {object} model - The model.
 * @returns {object} The readings (null when unknown).
 */
function readings(model) {
  const v = model.values;
  const battery = model.hasBattery ? round(num(v['g_sync.p_acc_lp'])) : null;
  const solarA = model.stringA ? num(v['dc_conv.dc_conv_struct[0].p_dc']) : null;
  const solarB = model.stringB ? num(v['dc_conv.dc_conv_struct[1].p_dc']) : null;
  const solarToday = kwh(
    sum(v['energy.e_dc_day[0]'], model.stringB ? v['energy.e_dc_day[1]'] : null),
  );
  const houseToday = kwh(v['energy.e_load_day']);
  const importToday = kwh(v['energy.e_grid_load_day']);
  const exportToday = kwh(v['energy.e_grid_feed_day']);
  const level = model.hasBattery ? percent(v['battery.soc']) : null;
  return {
    solarPower: round(sum(solarA, solarB)),
    solarPowerA: round(solarA),
    solarPowerB: round(solarB),
    acPower: round(num(v['g_sync.p_ac_sum_lp'])),
    housePower: round(num(v['g_sync.p_ac_load_sum_lp'])),
    gridPower: round(num(v['g_sync.p_ac_grid_sum_lp'])),
    batteryPower: battery,
    batteryChargePower: battery === null ? null : Math.max(0, -battery),
    batteryDischargePower: battery === null ? null : Math.max(0, battery),
    batteryLevel: level === null ? null : clamp(level, 0, 100),
    batteryStatus: model.hasBattery ? batteryStatus(v['battery.bat_status'] ?? null) : null,
    batteryHealth: model.hasBattery ? percent(v['battery.soh']) : null,
    batteryTemperature: model.hasBattery ? round(num(v['battery.temperature']), 1) : null,
    batteryCycles: model.hasBattery ? num(v['battery.cycles']) : null,
    batteryChargeIndex: model.hasBattery ? kwh(v['battery.stored_energy']) : null,
    batteryDischargeIndex: model.hasBattery ? kwh(v['battery.used_energy']) : null,
    socTarget: model.hasBattery ? percent(v['battery.soc_target']) : null,
    socMin: model.hasBattery ? percent(v['power_mng.soc_min']) : null,
    socMax: model.hasBattery ? percent(v['power_mng.soc_max']) : null,
    solarToday,
    solarIndex: kwh(
      sum(v['energy.e_dc_total[0]'], model.stringB ? v['energy.e_dc_total[1]'] : null),
    ),
    acToday: kwh(v['energy.e_ac_day']),
    houseToday,
    houseIndex: kwh(v['energy.e_load_total']),
    importToday,
    exportToday,
    importIndex: kwh(v['energy.e_grid_load_total']),
    exportIndex: kwh(v['energy.e_grid_feed_total']),
    // Share of the house covered without the grid, and share of the solar
    // energy used at home, today.
    autarky:
      houseToday && importToday !== null
        ? round(clamp(1 - importToday / houseToday, 0, 1) * 100)
        : null,
    selfConsumption:
      solarToday && exportToday !== null
        ? round(clamp(1 - exportToday / solarToday, 0, 1) * 100)
        : null,
    heatSinkTemperature: round(num(v['db.temp1']), 1),
    frequency: round(num(v['grid_pll[0].f']), 2),
    state: inverterState(v['prim_sm.state'] ?? null),
    island: num(v['prim_sm.island_flag']) === null ? null : v['prim_sm.island_flag'] !== 0,
    faults: activeFaults([0, 1, 2, 3].map((i) => v[`fault[${i}].flt`] ?? null)),
  };
}

export { createModel, identityOf, readings };
