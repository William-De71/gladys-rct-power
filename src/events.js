// -----------------------------------------------------------------------------
// Scene triggers and actions of the RCT Power integration.
//
// Triggers (one event per change seen between two readings; nothing is fired
// for the first reading after a start, nor for an inverter not created in
// Gladys):
//   - inverter_state_changed  the operating state changes (feed-in, standby,
//                             battery passive…);
//   - fault_raised            a fault of the manufacturer's table appears;
//   - fault_cleared           it is gone;
//   - island_mode_changed     the inverter leaves the grid and runs the
//                             house on the battery (power cut), or comes back;
//   - connection_changed      the inverter stops answering (after three
//                             readings in a row) or answers again.
// Powers, battery level and energies are states: the device features already
// trigger the scenes ("when the battery is above 90 %").
//
// Action: read_values, a fresh reading with its values as outputs.
// The keys, fields, options, variables and outputs are forever.
// -----------------------------------------------------------------------------

import { t, formatNumber } from './i18n.js';
import { faultText, INVERTER_STATES } from './objects.js';

const TRIGGERS = {
  STATE_CHANGED: 'inverter_state_changed',
  FAULT_RAISED: 'fault_raised',
  FAULT_CLEARED: 'fault_cleared',
  ISLAND_CHANGED: 'island_mode_changed',
  CONNECTION_CHANGED: 'connection_changed',
};
const SCENE_ACTIONS = { READ_VALUES: 'read_values' };
const CONNECTION = { LOST: 'lost', BACK: 'back' };
const ISLAND = { STARTED: 'started', ENDED: 'ended' };
// The state keys offered as options (standby appears twice in the table).
const STATE_KEYS = [...new Set([...Object.values(INVERTER_STATES), 'unknown'])];

const clip = (value, max) => String(value ?? '').slice(0, max);

/**
 * @description The common part of every event of an inverter.
 * @param {object} model - The inverter.
 * @returns {{device: string, inverter: string}} The data.
 */
const common = (model) => ({ device: model.key, inverter: clip(model.name, 100) });

/**
 * @description The events between two readings.
 * @param {object} seen - `{ state, faults, island }` of the previous reading.
 * @param {object} now - readings() of this one.
 * @param {string} language - The language of the texts.
 * @returns {Array<{key: string, data: object}>} The events.
 */
function changes(seen, now, language) {
  const events = [];
  if (seen.state && now.state && seen.state !== now.state) {
    events.push({
      key: TRIGGERS.STATE_CHANGED,
      data: {
        state: now.state,
        previous_state: seen.state,
        state_label: clip(t(`state_${now.state}`, language), 100),
      },
    });
  }
  if (seen.faults && now.faults) {
    for (const index of now.faults.filter((i) => !seen.faults.includes(i))) {
      events.push({
        key: TRIGGERS.FAULT_RAISED,
        data: { fault_index: index, fault_text: clip(faultText(index), 200) },
      });
    }
    for (const index of seen.faults.filter((i) => !now.faults.includes(i))) {
      events.push({
        key: TRIGGERS.FAULT_CLEARED,
        data: { fault_index: index, fault_text: clip(faultText(index), 200) },
      });
    }
  }
  if (seen.island !== null && now.island !== null && seen.island !== now.island) {
    events.push({
      key: TRIGGERS.ISLAND_CHANGED,
      data: { mode: now.island ? ISLAND.STARTED : ISLAND.ENDED },
    });
  }
  return events;
}

/**
 * @description The one-line summary of a reading.
 * @param {object} r - readings().
 * @param {string} language - The language.
 * @returns {string} "Solar 3,2 kW, house 0,8 kW, grid −2,1 kW, battery 76 %."
 */
function summary(r, language) {
  const kw = (w) => (w === null ? '—' : formatNumber(w / 1000, language, 1));
  const parts = [
    t('sumSolar', language, { kw: kw(r.solarPower) }),
    t('sumHouse', language, { kw: kw(r.housePower) }),
    t('sumGrid', language, { kw: kw(r.gridPower) }),
  ];
  if (r.batteryLevel !== null) {
    parts.push(t('sumBattery', language, { level: formatNumber(r.batteryLevel, language, 0) }));
  }
  const text = `${parts.join(', ')}.`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export { TRIGGERS, SCENE_ACTIONS, CONNECTION, ISLAND, STATE_KEYS, common, changes, summary, clip };
