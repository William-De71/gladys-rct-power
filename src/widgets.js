// -----------------------------------------------------------------------------
// Dashboard widgets, built from the last reading (no request to the inverter
// while building):
//
//   - live:   solar, house, grid (import or export) and battery powers, the
//             battery level; the state of the inverter, its faults, the
//             island mode;
//   - today:  solar production, house consumption, grid import and export of
//             the day, self-sufficiency and self-consumption; the battery
//             health and cycles when there is a battery.
//
// Each widget may be tied to one inverter (setting `inverter`); empty, it
// shows the first one. The content stays within the budget of the core (8
// components, 6 tiles, 2 texts, 1 status) and every text exists in the four
// languages.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { readings } from './inverter.js';
import { inverterName } from './device.js';
import { faultText } from './objects.js';
import { t, ago, formatNumber } from './i18n.js';

const WIDGETS = { LIVE: 'live', TODAY: 'today' };
const TTL = { LIVE: 15, TODAY: 300 };
// Small flows are noise: below this, the grid and the battery are "idle".
const IDLE_W = 30;

const STATE_COLOR = {
  feed_in: WIDGET_COLORS.SUCCESS,
  standby: WIDGET_COLORS.NEUTRAL,
  battery_passive: WIDGET_COLORS.WARNING,
  grid_passive: WIDGET_COLORS.INFO,
  unknown: WIDGET_COLORS.NEUTRAL,
};

/**
 * @description A power in a tile: W under 1 kW, kW above.
 * @param {number} watts - The power.
 * @returns {{value: number, unit: string}} The tile value.
 */
function power(watts) {
  const abs = Math.abs(watts);
  return abs < 1000
    ? { value: Math.round(abs), unit: 'W' }
    : { value: Math.round(abs / 100) / 10, unit: 'kW' };
}

/**
 * @description A text-only content.
 * @param {string} text - The text.
 * @param {number} [ttl] - Its lifetime, in seconds.
 * @returns {object} The content.
 */
const messageContent = (text, ttl = 30) => ({
  ttl_seconds: ttl,
  components: [{ type: 'text', variant: 'body', text }],
});

/**
 * @description The content of an inverter that never answered, or no inverter.
 * @param {object|null} model - The inverter.
 * @param {string} language - The language.
 * @param {number} ttl - The lifetime.
 * @returns {object|null} The content, null when there are values to show.
 */
function emptyContent(model, language, ttl) {
  if (!model) return messageContent(t('noInverter', language), ttl);
  if (!model.liveAt) {
    return messageContent(t('offlineBody', language, { inverter: inverterName(model) }), ttl);
  }
  return null;
}

/**
 * @description The live widget.
 * @param {object} options - Options.
 * @param {object|null} options.model - The inverter.
 * @param {string} options.language - The language.
 * @param {number} options.now - Now, in ms.
 * @returns {object} The content.
 */
function buildLiveWidget({ model, language, now }) {
  const empty = emptyContent(model, language, TTL.LIVE);
  if (empty) return empty;
  const r = readings(model);
  const components = [];
  if (r.solarPower !== null) {
    components.push({
      type: 'value',
      ...power(r.solarPower),
      label: t('tileSolar', language),
      icon: 'sun',
      color: r.solarPower > IDLE_W ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
    });
  }
  if (r.housePower !== null) {
    components.push({
      type: 'value',
      ...power(Math.max(0, r.housePower)),
      label: t('tileHouse', language),
      icon: 'home',
    });
  }
  if (r.gridPower !== null) {
    const exporting = r.gridPower < -IDLE_W;
    const importing = r.gridPower > IDLE_W;
    components.push({
      type: 'value',
      ...power(r.gridPower),
      label: t(exporting ? 'tileExport' : importing ? 'tileImport' : 'tileGrid', language),
      icon: exporting ? 'arrow-up-right' : 'arrow-down-left',
      color: exporting
        ? WIDGET_COLORS.SUCCESS
        : importing
          ? WIDGET_COLORS.DANGER
          : WIDGET_COLORS.NEUTRAL,
    });
  }
  if (r.batteryLevel !== null) {
    components.push({
      type: 'value',
      value: Math.round(r.batteryLevel),
      unit: '%',
      label: t('tileBattery', language),
      icon: 'battery',
      color:
        r.batteryLevel <= 10
          ? WIDGET_COLORS.DANGER
          : r.batteryLevel <= 25
            ? WIDGET_COLORS.WARNING
            : WIDGET_COLORS.SUCCESS,
    });
  }
  if (r.batteryPower !== null) {
    const charging = r.batteryPower < -IDLE_W;
    const discharging = r.batteryPower > IDLE_W;
    components.push({
      type: 'value',
      ...power(r.batteryPower),
      label: t(
        charging ? 'tileCharging' : discharging ? 'tileDischarging' : 'tileBatteryIdle',
        language,
      ),
      icon: charging ? 'battery-charging' : 'battery',
      color: charging ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL,
    });
  }

  const rows = [];
  if (!model.connected) {
    rows.push({
      label: t('rowConnection', language),
      value: t('offline', language),
      color: WIDGET_COLORS.DANGER,
    });
  }
  if (r.state) {
    rows.push({
      label: t('rowState', language),
      value: t(`state_${r.state}`, language).slice(0, 40),
      color: STATE_COLOR[r.state] ?? WIDGET_COLORS.INFO,
    });
  }
  if (r.island) {
    rows.push({
      label: t('rowGrid', language),
      value: t('islandOn', language),
      icon: 'zap-off',
      color: WIDGET_COLORS.WARNING,
    });
  }
  if (r.faults) {
    rows.push({
      label: t('rowFaults', language),
      value:
        r.faults.length === 0
          ? t('noFault', language)
          : r.faults.length === 1
            ? faultText(r.faults[0]).slice(0, 40)
            : t('faultsCount', language, { n: r.faults.length }),
      color: r.faults.length === 0 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
    });
  }
  if (rows.length > 0) components.push({ type: 'status', items: rows });
  components.push({
    type: 'text',
    variant: 'caption',
    text: t('updated', language, {
      inverter: inverterName(model),
      when: ago(model.liveAt, now, language),
    }).slice(0, 80),
  });
  return { ttl_seconds: TTL.LIVE, components };
}

/**
 * @description The today widget.
 * @param {object} options - Options.
 * @param {object|null} options.model - The inverter.
 * @param {string} options.language - The language.
 * @returns {object} The content.
 */
function buildTodayWidget({ model, language }) {
  const empty = emptyContent(model, language, TTL.TODAY);
  if (empty) return empty;
  const r = readings(model);
  const kwh = (value) => Math.round(value * 10) / 10;
  const tiles = [
    ['solarToday', 'tileSolarToday', 'sun', 'kWh'],
    ['houseToday', 'tileHouseToday', 'home', 'kWh'],
    ['importToday', 'tileImportToday', 'arrow-down-left', 'kWh'],
    ['exportToday', 'tileExportToday', 'arrow-up-right', 'kWh'],
    ['autarky', 'tileAutarky', 'shield', '%'],
    ['selfConsumption', 'tileSelfConsumption', 'refresh-cw', '%'],
  ];
  const components = tiles
    .filter(([key]) => r[key] !== null)
    .map(([key, label, icon, unit]) => ({
      type: 'value',
      value: unit === '%' ? Math.round(r[key]) : kwh(r[key]),
      unit,
      label: t(label, language),
      icon,
      ...(key === 'autarky' || key === 'selfConsumption'
        ? { color: r[key] >= 50 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.NEUTRAL }
        : {}),
    }));
  if (components.length === 0) return messageContent(t('noEnergyYet', language), TTL.TODAY);
  const rows = [];
  if (r.batteryHealth !== null) {
    rows.push({
      label: t('rowHealth', language),
      value: `${formatNumber(r.batteryHealth, language, 0)} %`,
      icon: 'heart',
      color: r.batteryHealth >= 80 ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.WARNING,
    });
  }
  if (r.batteryCycles !== null) {
    rows.push({
      label: t('rowCycles', language),
      value: formatNumber(r.batteryCycles, language, 0),
      icon: 'repeat',
    });
  }
  if (r.socMin !== null && r.socMax !== null) {
    rows.push({
      label: t('rowSocRange', language),
      value: `${formatNumber(r.socMin, language, 0)}–${formatNumber(r.socMax, language, 0)} %`,
      icon: 'sliders',
    });
  }
  if (rows.length > 0) components.push({ type: 'status', items: rows });
  return { ttl_seconds: TTL.TODAY, components };
}

export { WIDGETS, TTL, IDLE_W, power, messageContent, buildLiveWidget, buildTodayWidget };
