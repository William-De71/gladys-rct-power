// -----------------------------------------------------------------------------
// One Gladys device per RCT Power inverter, and its states.
//
// Every feature is read-only: the integration never writes to the inverter.
// The features of the second solar string only exist when it is connected,
// the battery ones when the inverter has a battery.
//
// Energy: only `grid_import_index` and `grid_export_index` (grid-sensor) and
// the production index count in the energy views of Gladys; the household
// consumption is `index-today`, not `index`, so a Linky or another meter
// that already counts the house is not counted twice.
//
// The feature keys, categories, types, units and bounds are forever
// (test/structure.test.js).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as C,
  DEVICE_FEATURE_TYPES as T,
  DEVICE_FEATURE_UNITS as U,
} from '@gladysassistant/integration-sdk';
import { readings } from './inverter.js';
import { faultText } from './objects.js';
import { t } from './i18n.js';

const DEVICE_TYPE = 'inverter';
const MAX_POWER = 100000;
const MAX_DAY_KWH = 1000;
const MAX_INDEX_KWH = 100000000;

const readOnly = { read_only: true, has_feedback: false };
const text = { category: C.TEXT, type: T.TEXT.TEXT, min: 0, max: 0, ...readOnly };
const sensor = (category, type, unit, min, max) => ({
  category,
  type,
  unit,
  min,
  max,
  ...readOnly,
});
const always = () => true;
const twoStrings = (m) => m.stringA && m.stringB;
const withBattery = (m) => m.hasBattery;

/**
 * @description The text of the active faults.
 * @param {number[]|null} faults - The indexes.
 * @param {string} language - The language.
 * @returns {string|null} "None", or "25: Insulation…; 90: …".
 */
function faultsText(faults, language) {
  if (faults === null) return null;
  if (faults.length === 0) return t('noFault', language);
  return faults.map((index) => `${index}: ${faultText(index)}`).join('; ');
}

// key → fields, when it exists, and the value from readings().
const FEATURES = [
  {
    key: 'status',
    ...text,
    when: always,
    value: (r, lang) => (r.state ? t(`state_${r.state}`, lang) : null),
  },
  { key: 'faults', ...text, when: always, value: (r, lang) => faultsText(r.faults, lang) },
  {
    key: 'solar_power',
    ...sensor(C.ENERGY_PRODUCTION_SENSOR, T.ENERGY_PRODUCTION_SENSOR.POWER, U.WATT, 0, MAX_POWER),
    when: always,
    value: (r) => r.solarPower,
  },
  {
    key: 'solar_power_a',
    ...sensor(C.ENERGY_PRODUCTION_SENSOR, T.ENERGY_PRODUCTION_SENSOR.POWER, U.WATT, 0, MAX_POWER),
    when: twoStrings,
    value: (r) => r.solarPowerA,
  },
  {
    key: 'solar_power_b',
    ...sensor(C.ENERGY_PRODUCTION_SENSOR, T.ENERGY_PRODUCTION_SENSOR.POWER, U.WATT, 0, MAX_POWER),
    when: twoStrings,
    value: (r) => r.solarPowerB,
  },
  {
    key: 'house_power',
    ...sensor(C.ENERGY_SENSOR, T.ENERGY_SENSOR.POWER, U.WATT, 0, MAX_POWER),
    when: always,
    value: (r) => (r.housePower === null ? null : Math.max(0, r.housePower)),
  },
  {
    key: 'grid_power',
    ...sensor(C.GRID_SENSOR, T.GRID_SENSOR.POWER, U.WATT, -MAX_POWER, MAX_POWER),
    when: always,
    value: (r) => r.gridPower,
  },
  {
    key: 'battery_level',
    ...sensor(C.BATTERY_STORAGE, T.BATTERY_STORAGE.BATTERY_LEVEL, U.PERCENT, 0, 100),
    when: withBattery,
    value: (r) => r.batteryLevel,
  },
  {
    key: 'battery_charge_power',
    ...sensor(C.BATTERY_STORAGE, T.BATTERY_STORAGE.CHARGE_POWER, U.WATT, 0, MAX_POWER),
    when: withBattery,
    value: (r) => r.batteryChargePower,
  },
  {
    key: 'battery_discharge_power',
    ...sensor(C.BATTERY_STORAGE, T.BATTERY_STORAGE.DISCHARGE_POWER, U.WATT, 0, MAX_POWER),
    when: withBattery,
    value: (r) => r.batteryDischargePower,
  },
  {
    key: 'battery_status',
    ...text,
    when: withBattery,
    value: (r, lang) => (r.batteryStatus ? t(`battery_${r.batteryStatus}`, lang) : null),
  },
  {
    key: 'solar_today',
    ...sensor(
      C.ENERGY_PRODUCTION_SENSOR,
      T.ENERGY_PRODUCTION_SENSOR.DAILY_PRODUCTION,
      U.KILOWATT_HOUR,
      0,
      MAX_DAY_KWH,
    ),
    when: always,
    value: (r) => r.solarToday,
  },
  {
    key: 'house_today',
    ...sensor(C.ENERGY_SENSOR, T.ENERGY_SENSOR.INDEX_TODAY, U.KILOWATT_HOUR, 0, MAX_DAY_KWH),
    when: always,
    value: (r) => r.houseToday,
  },
  {
    key: 'solar_index',
    ...sensor(
      C.ENERGY_PRODUCTION_SENSOR,
      T.ENERGY_PRODUCTION_SENSOR.INDEX,
      U.KILOWATT_HOUR,
      0,
      MAX_INDEX_KWH,
    ),
    when: always,
    value: (r) => r.solarIndex,
  },
  {
    key: 'grid_import_index',
    ...sensor(C.GRID_SENSOR, T.GRID_SENSOR.INPUT_INDEX, U.KILOWATT_HOUR, 0, MAX_INDEX_KWH),
    when: always,
    value: (r) => r.importIndex,
  },
  {
    key: 'grid_export_index',
    ...sensor(C.GRID_SENSOR, T.GRID_SENSOR.OUTPUT_INDEX, U.KILOWATT_HOUR, 0, MAX_INDEX_KWH),
    when: always,
    value: (r) => r.exportIndex,
  },
  {
    key: 'battery_charge_index',
    ...sensor(C.BATTERY_STORAGE, T.BATTERY_STORAGE.CHARGE_INDEX, U.KILOWATT_HOUR, 0, MAX_INDEX_KWH),
    when: withBattery,
    value: (r) => r.batteryChargeIndex,
  },
  {
    key: 'battery_discharge_index',
    ...sensor(
      C.BATTERY_STORAGE,
      T.BATTERY_STORAGE.DISCHARGE_INDEX,
      U.KILOWATT_HOUR,
      0,
      MAX_INDEX_KWH,
    ),
    when: withBattery,
    value: (r) => r.batteryDischargeIndex,
  },
  {
    key: 'heat_sink_temperature',
    ...sensor(C.DEVICE_TEMPERATURE_SENSOR, T.SENSOR.DECIMAL, U.CELSIUS, -40, 120),
    when: always,
    value: (r) => r.heatSinkTemperature,
  },
  {
    key: 'battery_temperature',
    ...sensor(C.DEVICE_TEMPERATURE_SENSOR, T.SENSOR.DECIMAL, U.CELSIUS, -40, 120),
    when: withBattery,
    value: (r) => r.batteryTemperature,
  },
];
const FEATURE_KEYS = FEATURES.map((feature) => feature.key);

/**
 * @description The external ids of an inverter.
 * @param {object} gladys - The SDK client (externalIds).
 * @param {string} id - The inverter id (serial number).
 * @returns {{device: string, feature: Function}} The ids.
 */
const idsOf = (gladys, id) => gladys.externalIds(DEVICE_TYPE, id);

/**
 * @description The name of an inverter as Gladys shows it.
 * @param {object} model - The inverter.
 * @returns {string} The name.
 */
const inverterName = (model) => String(model.name || 'RCT Power').slice(0, 80);

/**
 * @description The features an inverter has.
 * @param {object} model - The inverter.
 * @returns {object[]} The FEATURES entries.
 */
const featuresOf = (model) => FEATURES.filter((feature) => feature.when(model));

/**
 * @description The device offered on the Discovery screen.
 * @param {object} gladys - The SDK client.
 * @param {object} model - The inverter.
 * @param {string} [language] - The language of the names.
 * @returns {object} The device.
 */
function buildDevice(gladys, model, language = 'en') {
  const ids = idsOf(gladys, model.id);
  return {
    name: inverterName(model),
    external_id: ids.device,
    model: 'RCT Power',
    should_poll: false,
    params: [
      { name: 'RCT_HOST', value: model.host },
      { name: 'RCT_PORT', value: String(model.port) },
      { name: 'RCT_SERIAL', value: model.serial || '' },
    ],
    features: featuresOf(model).map((feature) => {
      // eslint-disable-next-line no-unused-vars
      const { key, value, when, ...fields } = feature;
      return {
        ...fields,
        name: `${inverterName(model)} – ${t(`feature_${key}`, language)}`.slice(0, 100),
        external_id: ids.feature(key),
      };
    }),
  };
}

/**
 * @description The states of an inverter (unknown values left out).
 * @param {object} gladys - The SDK client.
 * @param {object} model - The inverter.
 * @param {string} [language] - The language of the texts.
 * @returns {Array<{device_feature_external_id: string, state?: number, text?: string}>} The states.
 */
function buildStates(gladys, model, language = 'en') {
  const ids = idsOf(gladys, model.id);
  const r = readings(model);
  const states = [];
  for (const feature of featuresOf(model)) {
    const value = feature.value(r, language);
    if (value === null || value === undefined) continue;
    const id = ids.feature(feature.key);
    if (feature.category === C.TEXT) {
      states.push({ device_feature_external_id: id, text: String(value).slice(0, 200) });
    } else {
      states.push({
        device_feature_external_id: id,
        state: Math.min(feature.max, Math.max(feature.min, value)),
      });
    }
  }
  return states;
}

export {
  DEVICE_TYPE,
  FEATURES,
  FEATURE_KEYS,
  idsOf,
  inverterName,
  featuresOf,
  faultsText,
  buildDevice,
  buildStates,
};
