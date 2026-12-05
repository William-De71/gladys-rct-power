// -----------------------------------------------------------------------------
// The objects the integration reads, from the table of ids of the RCT Power
// serial communication protocol (document version 1.14), with their type in
// that table, and the tables of inverter states and faults of the document.
//
// Groups (how often they are read):
//   - identity: at start-up, at each scan and every hour;
//   - live:     at each reading ("Reading interval", 30 s by default);
//   - energy:   every 5 minutes (counters, temperatures, battery health).
// Battery objects are only read when the inverter has a battery.
// -----------------------------------------------------------------------------

const GROUPS = { IDENTITY: 'identity', LIVE: 'live', ENERGY: 'energy' };

// name -> { id, type, group, battery? }
const OBJECTS = {
  // Identity.
  inverter_sn: { id: 0x7924abd9, type: 'string', group: GROUPS.IDENTITY },
  android_description: { id: 0xebc62737, type: 'string', group: GROUPS.IDENTITY },
  svnversion: { id: 0xddd1c2d0, type: 'string', group: GROUPS.IDENTITY },
  'dc_conv.dc_conv_struct[0].enabled': { id: 0x701a0482, type: 'bool', group: GROUPS.IDENTITY },
  'dc_conv.dc_conv_struct[1].enabled': { id: 0xfed51bd2, type: 'bool', group: GROUPS.IDENTITY },
  'battery.bms_sn': { id: 0x16a1f844, type: 'string', group: GROUPS.IDENTITY },
  'power_mng.n_batteries': { id: 0x663f1452, type: 'uint8', group: GROUPS.IDENTITY },
  'buf_v_control.power_reduction_max_solar': {
    id: 0x4bc0f974,
    type: 'float',
    group: GROUPS.IDENTITY,
  },

  // Live.
  'dc_conv.dc_conv_struct[0].p_dc': { id: 0xb5317b78, type: 'float', group: GROUPS.LIVE },
  'dc_conv.dc_conv_struct[1].p_dc': { id: 0xaa9aa253, type: 'float', group: GROUPS.LIVE },
  'g_sync.p_ac_sum_lp': { id: 0xdb2d69ae, type: 'float', group: GROUPS.LIVE },
  'g_sync.p_ac_load_sum_lp': { id: 0x1ac87aa0, type: 'float', group: GROUPS.LIVE },
  'g_sync.p_ac_grid_sum_lp': { id: 0x91617c58, type: 'float', group: GROUPS.LIVE },
  'prim_sm.state': { id: 0x5f33284e, type: 'uint8', group: GROUPS.LIVE },
  'prim_sm.island_flag': { id: 0x3623d82a, type: 'uint16', group: GROUPS.LIVE },
  'fault[0].flt': { id: 0x37f9d5ca, type: 'uint32', group: GROUPS.LIVE },
  'fault[1].flt': { id: 0x234b4736, type: 'uint32', group: GROUPS.LIVE },
  'fault[2].flt': { id: 0x3b7fcd47, type: 'uint32', group: GROUPS.LIVE },
  'fault[3].flt': { id: 0x7f813d73, type: 'uint32', group: GROUPS.LIVE },
  'g_sync.p_acc_lp': { id: 0x400f015b, type: 'float', group: GROUPS.LIVE, battery: true },
  'battery.soc': { id: 0x959930bf, type: 'float', group: GROUPS.LIVE, battery: true },
  'battery.bat_status': { id: 0x70a2af4f, type: 'int32', group: GROUPS.LIVE, battery: true },

  // Energy and slow values.
  'energy.e_dc_day[0]': { id: 0x2ae703f2, type: 'float', group: GROUPS.ENERGY },
  'energy.e_dc_day[1]': { id: 0xfbf3ce97, type: 'float', group: GROUPS.ENERGY },
  'energy.e_dc_total[0]': { id: 0xfc724a9e, type: 'float', group: GROUPS.ENERGY },
  'energy.e_dc_total[1]': { id: 0x68eefd3d, type: 'float', group: GROUPS.ENERGY },
  'energy.e_ac_day': { id: 0xbd55905f, type: 'float', group: GROUPS.ENERGY },
  'energy.e_load_day': { id: 0x2f3c1d7d, type: 'float', group: GROUPS.ENERGY },
  'energy.e_load_total': { id: 0xeff4b537, type: 'float', group: GROUPS.ENERGY },
  'energy.e_grid_feed_day': { id: 0x3c87c4f5, type: 'float', group: GROUPS.ENERGY },
  'energy.e_grid_load_day': { id: 0x867def7d, type: 'float', group: GROUPS.ENERGY },
  'energy.e_grid_feed_total': { id: 0x44d4c533, type: 'float', group: GROUPS.ENERGY },
  'energy.e_grid_load_total': { id: 0x62fbe7dc, type: 'float', group: GROUPS.ENERGY },
  'db.temp1': { id: 0xf79d41d9, type: 'float', group: GROUPS.ENERGY },
  'grid_pll[0].f': { id: 0x1c4a665f, type: 'float', group: GROUPS.ENERGY },
  'battery.stored_energy': { id: 0x5570401b, type: 'float', group: GROUPS.ENERGY, battery: true },
  'battery.used_energy': { id: 0xa9033880, type: 'float', group: GROUPS.ENERGY, battery: true },
  'battery.soh': { id: 0x381b8bf9, type: 'float', group: GROUPS.ENERGY, battery: true },
  'battery.temperature': { id: 0x902afafb, type: 'float', group: GROUPS.ENERGY, battery: true },
  'battery.cycles': { id: 0xc0df2978, type: 'int32', group: GROUPS.ENERGY, battery: true },
  'battery.soc_target': { id: 0x8b9ff008, type: 'float', group: GROUPS.ENERGY, battery: true },
  'power_mng.soc_min': { id: 0xce266f0f, type: 'float', group: GROUPS.ENERGY, battery: true },
  'power_mng.soc_max': { id: 0x97997c93, type: 'float', group: GROUPS.ENERGY, battery: true },
};

const BY_ID = new Map(Object.entries(OBJECTS).map(([name, o]) => [o.id, { name, ...o }]));

/**
 * @description The names of the objects of a group.
 * @param {string} group - GROUPS value.
 * @param {boolean} battery - Whether the inverter has a battery.
 * @returns {string[]} The names.
 */
const namesOf = (group, battery) =>
  Object.entries(OBJECTS)
    .filter(([, o]) => o.group === group && (battery || !o.battery))
    .map(([name]) => name);

// Table 12 of the document: prim_sm.state.
const INVERTER_STATES = {
  0: 'standby',
  1: 'initialization',
  2: 'standby',
  3: 'efficiency',
  4: 'insulation_check',
  5: 'island_check',
  6: 'power_check',
  7: 'symmetry',
  8: 'relays_test',
  9: 'grid_passive',
  10: 'prepare_battery_passive',
  11: 'battery_passive',
  12: 'hardware_check',
  13: 'feed_in',
};

/**
 * @description The state key of prim_sm.state.
 * @param {number|null} value - The value.
 * @returns {string|null} A key of INVERTER_STATES values, 'unknown', or null.
 */
function inverterState(value) {
  if (value === null || value === undefined) return null;
  return INVERTER_STATES[value] ?? 'unknown';
}

// Table 11 of the document: one bit per fault in fault[0..3].flt (bit 0 of
// fault[0].flt is fault 0). The descriptions are those of the manufacturer,
// in English.
const FAULTS = [
  'TRAP occurred',
  "RTC can't be configured",
  'RTC 1Hz signal timeout',
  'Hardware Stop by 3.3V fault',
  'Hardware Stop by PWM Logic',
  'Hardware Stop by Uzk overvoltage',
  'Uzk+ is over limit',
  'Uzk- is over limit',
  'Throttle Phase L1 overcurrent',
  'Throttle Phase L2 overcurrent',
  'Throttle Phase L3 overcurrent',
  'Buffer capacitor voltage',
  'Quartz fault',
  'Grid under-voltage phase 1',
  'Grid under-voltage phase 2',
  'Grid under-voltage phase 3',
  'Battery overcurrent',
  'Relays test failed',
  'Board over temperature',
  'Core over temperature',
  'Sink 1 over temperature',
  'Sink 2 over temperature',
  'Error by I2C communication with Power Board',
  'Power Board error',
  'PWM output ports defect',
  'Insulation is too small or not plausible',
  'I DC Component Max (1 A)',
  'I DC Component Max Slow (47 mA)',
  'One of the DSD channels possibly defect (too big current offset)',
  'Error by RS485 communication with Relays Box',
  'Phase to phase over voltage',
  'IGBT L1 BH defect',
  'IGBT L1 BL defect',
  'IGBT L2 BH defect',
  'IGBT L2 BL defect',
  'IGBT L3 BH defect',
  'IGBT L3 BL defect',
  'Long term over voltage phase 1',
  'Long term over voltage phase 2',
  'Long term over voltage phase 3',
  'Over voltage phase 1, level 1',
  'Over voltage phase 1, level 2',
  'Over voltage phase 2, level 1',
  'Over voltage phase 2, level 2',
  'Over voltage phase 3, level 1',
  'Over voltage phase 3, level 2',
  'Over frequency, level 1',
  'Over frequency, level 2',
  'Under voltage phase 1, level 1',
  'Under voltage phase 1, level 2',
  'Under voltage phase 2, level 1',
  'Under voltage phase 2, level 2',
  'Under voltage phase 3, level 1',
  'Under voltage phase 3, level 2',
  'Under frequency, level 1',
  'Under frequency, level 2',
  'CPU exception NMI',
  'CPU exception HardFault',
  'CPU exception MemManage',
  'CPU exception BusFault',
  'CPU exception UsageFault',
  'RTC power on reset',
  'RTC oscillation stops',
  'RTC supply voltage drop',
  'Jump of RCD current DC + AC > 30 mA',
  'Jump of RCD current DC > 60 mA',
  'Jump of RCD current AC > 150 mA',
  'RCD current > 300 mA',
  'Incorrect 5 V',
  'Incorrect -9 V',
  'Incorrect 9 V',
  'Incorrect 3.3 V',
  'Failure of RDC calibration',
  'Failure of I2C',
  'AFI frequency generator failure',
  'Sink temperature too high',
  'Uzk is over limit',
  'Usg A is over limit',
  'Usg B is over limit',
  'Switching on conditions Umin phase 1',
  'Switching on conditions Umax phase 1',
  'Switching on conditions Fmin phase 1',
  'Switching on conditions Fmax phase 1',
  'Switching on conditions Umin phase 2',
  'Switching on conditions Umax phase 2',
  'Battery current sensor defect',
  'Battery booster damaged',
  'Switching on conditions Umin phase 3',
  'Switching on conditions Umax phase 3',
  'Voltage surge or average offset too big on AC terminals (phase failure)',
  'Inverter is disconnected from the household grid',
  'Difference of the measured +9 V between DSP and PIC is too big',
  '1.5 V error',
  '2.5 V error',
  '1.5 V measurement difference',
  '2.5 V measurement difference',
  'The battery voltage is outside of the expected range',
  'Unable to start the main PIC software',
  'PIC bootloader detected unexpectedly',
  'Phase position error (not 120° as expected)',
  'Battery overvoltage',
  'Throttle current is unstable',
  'Internal and external grid voltage differ too much in phase 1',
  'Internal and external grid voltage differ too much in phase 2',
  'Internal and external grid voltage differ too much in phase 3',
  'External emergency turn off signal is active',
  'Battery is empty, no more energy for standby',
  'CAN communication timeout with battery',
  'Timing problem',
  "Battery IGBT's heat sink over temperature",
  'Battery heat sink temperature too high',
  'Internal Relays Box error',
  'Relays Box PE off error',
  'Relays Box PE on error',
  'Internal battery error',
  'Parameter changed',
  '3 attempts of island building failed',
  'Phase to phase under voltage',
  'System reset detected',
  'Update detected',
  'FRT over-voltage',
  'FRT under-voltage',
  'IGBT L1 free wheeling diode defect',
  'IGBT L2 free wheeling diode defect',
  'IGBT L3 free wheeling diode defect',
  '1 phase mode is activated but not allowed for this device class',
  'Island detected',
];

/**
 * @description The active fault indexes of the four bit fields.
 * @param {Array<number|null>} fields - fault[0..3].flt.
 * @returns {number[]|null} The indexes (null when no field was read).
 */
function activeFaults(fields) {
  if (fields.every((field) => field === null || field === undefined)) return null;
  const faults = [];
  fields.forEach((field, word) => {
    const value = Number(field ?? 0) >>> 0;
    for (let bit = 0; bit < 32; bit += 1) {
      if ((value >>> bit) & 1) faults.push(word * 32 + bit);
    }
  });
  return faults;
}

/**
 * @description The manufacturer's description of a fault.
 * @param {number} index - The fault index.
 * @returns {string} The description.
 */
const faultText = (index) => FAULTS[index] ?? `Fault ${index}`;

// battery.bat_status: a bit field; bit 3 charging, bit 10 discharging, both
// at once while calibrating, bit 11 balancing, 0 normal.
const BATTERY_STATUS_BITS = { CHARGING: 1 << 3, DISCHARGING: 1 << 10, BALANCING: 1 << 11 };

/**
 * @description The status key of battery.bat_status.
 * @param {number|null} value - The bit field.
 * @returns {string|null} normal, charging, discharging, calibrating, balancing, other.
 */
function batteryStatus(value) {
  if (value === null || value === undefined) return null;
  const v = Number(value) >>> 0;
  if (v === 0) return 'normal';
  const charging = (v & BATTERY_STATUS_BITS.CHARGING) !== 0;
  const discharging = (v & BATTERY_STATUS_BITS.DISCHARGING) !== 0;
  if (charging && discharging) return 'calibrating';
  if (v & BATTERY_STATUS_BITS.BALANCING) return 'balancing';
  if (charging) return 'charging';
  if (discharging) return 'discharging';
  return 'other';
}

export {
  GROUPS,
  OBJECTS,
  BY_ID,
  namesOf,
  INVERTER_STATES,
  inverterState,
  FAULTS,
  activeFaults,
  faultText,
  batteryStatus,
};
