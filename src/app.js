// -----------------------------------------------------------------------------
// The RCT Power integration: every handler, registered on a Gladys client.
//
//   - inverters: the addresses typed in the configuration and those of the
//     devices already created; each address answering inverter_sn is an
//     inverter, keyed by its serial number. The inverters do not announce
//     themselves on the network, so there is no discovery scan;
//   - readings: a short TCP session per reading (rct-client.js), the live
//     values every "Reading interval" (30 s by default), the energy counters
//     every 5 minutes, the identity every hour; only the changed states are
//     published (publishChangedStates);
//   - scene triggers on the changes between two readings (events.js);
//   - read only: nothing is ever written to the inverter.
//
// Transport: local. index.js only creates the SDK client; the tests drive this
// module with the fake Gladys of the SDK and a fake inverter on 127.0.0.1.
// -----------------------------------------------------------------------------

import { logger as sdkLogger } from '@gladysassistant/integration-sdk';
import {
  normalizeConfig,
  readLanguage,
  guessLanguage,
  resolveTimezone,
  INTERNAL_KEYS,
  AUTO_LANGUAGE,
} from './config.js';
import { createRctClient } from './rct-client.js';
import { GROUPS, namesOf } from './objects.js';
import { createModel, identityOf, readings } from './inverter.js';
import { buildDevice, buildStates, idsOf, inverterName, faultsText } from './device.js';
import { TRIGGERS, SCENE_ACTIONS, CONNECTION, common, changes, summary, clip } from './events.js';
import { WIDGETS, buildLiveWidget, buildTodayWidget } from './widgets.js';
import { createState, DEFAULT_PATH } from './state.js';
import { t, all, isLanguage } from './i18n.js';

const ACTIONS = { TEST: 'test_connection' };
const TICK_MS = 5000;
const ENERGY_EVERY_MS = 5 * 60 * 1000;
const IDENTITY_EVERY_MS = 60 * 60 * 1000;
// Readings failed in a row before the inverter is "lost".
const LOST_AFTER_FAILURES = 3;
// After a failure, wait at least this long before the next try.
const RETRY_MS = 60 * 1000;
// requestWidgetRefresh: at most once every 10 s per widget.
const WIDGET_REFRESH_GAP_MS = 10 * 1000;
// publishChangedStates also re-sends an unchanged value this old.
const HEARTBEAT_MS = 30 * 60 * 1000;

const addressKey = (address) => `${address.host}:${address.port}`;
const paramOf = (device, name) => (device.params ?? []).find((param) => param.name === name)?.value;
const shape = (model) => `${model.hasBattery}|${model.stringA}|${model.stringB}`;

/**
 * @description Register every handler of the integration on a Gladys client.
 * @param {object} gladys - A GladysIntegration (or the fake Gladys of the SDK).
 * @param {object} [options] - Options.
 * @param {object} [options.client] - An RCT client (tests).
 * @param {Function} [options.now] - `() => ms` (tests).
 * @param {string|null} [options.statePath] - File of the state (null: memory).
 * @param {number} [options.tickMs] - Clock period, 0 for none (tests).
 * @param {string} [options.timezone] - IANA timezone (language guess).
 * @param {object} [options.logger] - Logger.
 * @returns {object} Handles for the tests.
 */
function createApp(
  gladys,
  {
    client = createRctClient(),
    now = () => Date.now(),
    statePath = DEFAULT_PATH,
    tickMs = TICK_MS,
    timezone = resolveTimezone(),
    logger = sdkLogger,
  } = {},
) {
  const state = createState({ path: statePath, logger });
  let config = normalizeConfig({});
  let language = null;
  // device external id -> model (inverter.js)
  const models = new Map();
  let lastDiscovery = null;
  let lastStatus = null;
  let finding = null;
  let timer = null;
  const pending = new Set();
  const widgetRefreshedAt = new Map();

  const textLanguage = () =>
    config.language !== AUTO_LANGUAGE ? config.language : (language ?? guessLanguage(timezone));
  const createdIds = () => new Set((gladys.devices ?? []).map((device) => device.external_id));
  const list = () => [...models.values()];
  const address = (model) => ({ host: model.host, port: model.port });

  /**
   * @description Keep a promise for `idle()` (tests), and log its failure.
   * @param {Promise<unknown>} promise - The work.
   * @param {string} what - What it does.
   */
  function track(promise, what) {
    const tracked = Promise.resolve(promise)
      .catch((err) => logger.warn(`${what} failed: ${err?.message ?? err}`))
      .finally(() => pending.delete(tracked));
    pending.add(tracked);
  }

  // --- Publishing ---------------------------------------------------------------

  /** @description Offer every inverter on the Discovery screen. */
  async function publishDiscovery({ force = false } = {}) {
    if (!gladys.connected) return;
    const devices = list().map((model) => buildDevice(gladys, model, textLanguage()));
    const signature = JSON.stringify(devices);
    if (!force && signature === lastDiscovery) return;
    try {
      await gladys.publishDiscoveredDevices(devices);
      lastDiscovery = signature;
    } catch (err) {
      logger.error('Unable to publish the discovered devices', err);
    }
  }

  /**
   * @description Publish the changed states of an inverter the user created.
   * @param {object} model - The inverter.
   */
  async function publishStates(model) {
    if (!gladys.connected || !createdIds().has(model.key) || !model.liveAt) return;
    const states = buildStates(gladys, model, textLanguage());
    if (states.length === 0) return;
    try {
      await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    } catch (err) {
      logger.error('Unable to publish the states', err);
    }
  }

  /** @description Ask Gladys to fetch the widgets again (10 s apart at least). */
  function refreshWidgets() {
    if (!gladys.connected) return;
    Object.values(WIDGETS).forEach((key) => {
      const last = widgetRefreshedAt.get(key) ?? -Infinity;
      if (now() - last < WIDGET_REFRESH_GAP_MS) return;
      widgetRefreshedAt.set(key, now());
      try {
        gladys.requestWidgetRefresh(key);
      } catch (err) {
        logger.warn(`Unable to refresh the widget ${key}: ${err.message}`);
      }
    });
  }

  /** @description Show the state in the Configuration screen. */
  async function reportStatus() {
    const connected = list().filter((model) => model.connected).length;
    const known = Math.max(models.size, config.inverters.length);
    const status =
      known === 0
        ? { connected: false, message: all('statusNoInverter') }
        : connected === 0
          ? { connected: false, message: all('statusNoneConnected', { inverters: known }) }
          : { connected: true, message: all('statusOk', { connected, inverters: known }) };
    const signature = JSON.stringify(status);
    if (!gladys.connected || signature === lastStatus) return;
    lastStatus = signature;
    try {
      await gladys.setConnectionStatus(status.connected, status.message);
    } catch (err) {
      lastStatus = null;
      logger.error('Unable to report the status', err);
    }
  }

  /**
   * @description Fire a scene event for a created inverter; a refusal is logged.
   * @param {object} model - The inverter.
   * @param {string} key - The trigger.
   * @param {object} data - Its data (device and inverter added).
   */
  async function fire(model, key, data = {}) {
    if (!gladys.connected || !createdIds().has(model.key)) return;
    try {
      await gladys.publishSceneEvent(key, { ...common(model), ...data });
    } catch (err) {
      logger.warn(`Scene event ${key} refused: ${err.message}`);
    }
  }

  // --- Inverters ----------------------------------------------------------------

  /**
   * @description Add or update the model of an inverter that answered.
   * @param {object} values - The identity values read.
   * @param {{host: string, port: number}} where - Its address.
   * @returns {object} The model.
   */
  function upsertModel(values, where) {
    const identity = identityOf(values, where);
    const key = idsOf(gladys, identity.id).device;
    let model = models.get(key);
    if (!model) {
      model = createModel({ key, ...identity, host: where.host, port: where.port });
      models.set(key, model);
    } else {
      Object.assign(model, identity, { host: where.host, port: where.port });
    }
    Object.assign(model.values, values);
    model.identityAt = now();
    state.setInverter(key, {
      id: identity.id,
      name: identity.name,
      host: where.host,
      port: where.port,
      serial: identity.serial,
      hasBattery: identity.hasBattery,
      stringA: identity.stringA,
      stringB: identity.stringB,
    });
    return model;
  }

  /**
   * @description The addresses to watch: typed, and those of created devices.
   * @returns {Map<string, {host: string, port: number}>} The candidates.
   */
  function candidates() {
    const result = new Map();
    const add = (entry) => {
      if (entry?.host && entry.port)
        result.set(addressKey(entry), { host: entry.host, port: Number(entry.port) });
    };
    config.inverters.forEach(add);
    for (const device of gladys.devices ?? []) {
      add({ host: paramOf(device, 'RCT_HOST'), port: Number(paramOf(device, 'RCT_PORT')) });
    }
    return result;
  }

  /**
   * @description Reach the addresses that have no inverter yet.
   * @returns {Promise<void>} Done.
   */
  function findInverters() {
    if (finding) return finding;
    finding = (async () => {
      const wanted = candidates();
      // An address may have moved to another inverter (DHCP): only keep the
      // models of the addresses still wanted.
      for (const model of list()) {
        if (!wanted.has(addressKey(model)) && !createdIds().has(model.key)) {
          models.delete(model.key);
        }
      }
      const mapped = new Set(list().map((model) => addressKey(model)));
      for (const [key, where] of wanted) {
        if (mapped.has(key)) continue;
        try {
          const { values } = await client.read(where, namesOf(GROUPS.IDENTITY, true));
          if (!values.inverter_sn) throw new Error('no serial number');
          const model = upsertModel(values, where);
          logger.info(`Inverter ${model.name} (${model.serial}) at ${key}`);
          mapped.add(key);
        } catch (err) {
          logger.warn(`No RCT Power inverter at ${key}: ${err.message}`);
          // Known before: keep it (its device stays the same) and retry later.
          const kept = state.inverters().find((i) => `${i.host}:${i.port}` === key);
          if (kept && !models.has(kept.key)) {
            models.set(
              kept.key,
              createModel({ ...kept, key: kept.key, failures: 1, error: err.message }),
            );
            mapped.add(key);
          }
        }
      }
      state.save();
      await publishDiscovery();
      await reportStatus();
    })().finally(() => {
      finding = null;
    });
    return finding;
  }

  /**
   * @description Read an inverter: live values, and what is due.
   * @param {object} model - The inverter.
   * @param {object} [options] - Options.
   * @param {boolean} [options.force] - Read now even if not due (scene action).
   * @returns {Promise<boolean>} Whether the reading worked.
   */
  async function readInverter(model, { force = false } = {}) {
    if (model.busy) return model.busy;
    const at = now();
    if (!force && model.lastTryAt !== undefined) {
      const gap = model.failures > 0 ? Math.max(RETRY_MS, config.readingSeconds * 1000) : 0;
      if (at - model.lastTryAt < Math.max(gap, config.readingSeconds * 1000 - TICK_MS / 2)) {
        return model.connected;
      }
    }
    model.busy = (async () => {
      model.lastTryAt = at;
      const identityDue = !model.identityAt || at - model.identityAt >= IDENTITY_EVERY_MS;
      const energyDue = !model.energyAt || at - model.energyAt >= ENERGY_EVERY_MS;
      const names = [
        ...(identityDue ? namesOf(GROUPS.IDENTITY, true) : []),
        ...namesOf(GROUPS.LIVE, model.hasBattery),
        ...(energyDue ? namesOf(GROUPS.ENERGY, model.hasBattery) : []),
      ];
      try {
        const { values } = await client.read(address(model), names);
        const before = shape(model);
        if (identityDue && values.inverter_sn) upsertModel(values, address(model));
        Object.assign(model.values, values);
        model.liveAt = now();
        if (energyDue) model.energyAt = now();
        const wasLost = model.lostFired;
        model.connected = true;
        model.everConnected = true;
        model.failures = 0;
        model.lostFired = false;
        model.error = null;
        // A battery or a second string seen at the first reading: read their
        // values now, and offer the new features.
        if (shape(model) !== before) {
          state.save();
          await publishDiscovery();
        }
        if (wasLost) await fire(model, TRIGGERS.CONNECTION_CHANGED, { state: CONNECTION.BACK });
        const r = readings(model);
        const events = model.seen.initialized ? changes(model.seen, r, textLanguage()) : [];
        model.seen = { initialized: true, state: r.state, faults: r.faults, island: r.island };
        for (const event of events) await fire(model, event.key, event.data);
        await publishStates(model);
        if (events.length > 0) refreshWidgets();
        return true;
      } catch (err) {
        model.connected = false;
        model.failures += 1;
        model.error = err.message;
        logger.warn(`Reading ${model.name} failed (${model.failures}): ${err.message}`);
        if (model.everConnected && !model.lostFired && model.failures >= LOST_AFTER_FAILURES) {
          model.lostFired = true;
          await fire(model, TRIGGERS.CONNECTION_CHANGED, {
            state: CONNECTION.LOST,
            error: clip(err.message, 300),
          });
          refreshWidgets();
        }
        return false;
      } finally {
        await reportStatus();
      }
    })().finally(() => {
      model.busy = null;
    });
    return model.busy;
  }

  /** @description The clock: due readings, addresses not reached yet. */
  async function tick() {
    const wanted = candidates();
    const mapped = new Set(list().map((model) => addressKey(model)));
    if ([...wanted.keys()].some((key) => !mapped.has(key))) {
      const lastFind = tick.lastFindAt ?? -Infinity;
      if (now() - lastFind >= RETRY_MS) {
        tick.lastFindAt = now();
        await findInverters();
      }
    }
    await Promise.all(list().map((model) => readInverter(model)));
  }

  /**
   * @description The inverter of a scene action or a widget.
   * @param {string} [key] - A device external id (empty: the first inverter).
   * @returns {object} The inverter.
   */
  function inverterOf(key) {
    if (key) {
      const model = models.get(String(key));
      if (!model) throw new Error(`Unknown RCT Power inverter: ${key}`);
      return model;
    }
    const model = list().find((m) => m.connected) ?? list()[0];
    if (!model) throw new Error('No RCT Power inverter known yet');
    return model;
  }

  // --- Scene action -------------------------------------------------------------

  gladys.onSceneAction(SCENE_ACTIONS.READ_VALUES, async (fields = {}) => {
    const model = inverterOf(fields.device);
    const ok = await readInverter(model, { force: true });
    if (!ok && !model.liveAt) throw new Error(`${inverterName(model)} does not answer`);
    const r = readings(model);
    const lang = textLanguage();
    return {
      answered: ok,
      solar_power_w: r.solarPower,
      house_power_w: r.housePower,
      grid_power_w: r.gridPower,
      battery_level: r.batteryLevel,
      battery_power_w: r.batteryPower,
      solar_today_kwh: r.solarToday,
      house_today_kwh: r.houseToday,
      grid_import_today_kwh: r.importToday,
      grid_export_today_kwh: r.exportToday,
      self_sufficiency_percent: r.autarky,
      state: r.state ? clip(t(`state_${r.state}`, lang), 100) : '',
      faults: clip(faultsText(r.faults, lang) ?? '', 1000),
      summary: clip(summary(r, lang), 300),
    };
  });

  // --- Configuration button -----------------------------------------------------

  gladys.onAction(ACTIONS.TEST, async () => {
    await findInverters();
    const lines = [];
    const reached = new Set();
    for (const model of list()) {
      const ok = await readInverter(model, { force: true });
      if (!ok) continue;
      reached.add(addressKey(model));
      const r = readings(model);
      lines.push((lang) =>
        t('testLine', lang, {
          inverter: inverterName(model),
          address: addressKey(model),
          serial: model.serial || '—',
          firmware: model.firmware || '—',
          state: r.state ? t(`state_${r.state}`, lang) : '—',
          solar: r.solarPower ?? '—',
          battery:
            r.batteryLevel === null ? t('testNoBattery', lang) : `${Math.round(r.batteryLevel)} %`,
        }),
      );
    }
    for (const [key, where] of candidates()) {
      if (reached.has(key)) continue;
      const model = list().find((m) => addressKey(m) === key);
      const error =
        model?.error ??
        (await client.read(where, ['inverter_sn']).then(
          () => null,
          (err) => err.message,
        ));
      lines.push((lang) =>
        t('testUnreachable', lang, { address: key, error: String(error ?? '?').slice(0, 120) }),
      );
    }
    if (lines.length === 0) return all('statusNoInverter');
    return all((lang) => lines.map((line) => line(lang)).join('\n'));
  });

  // --- Widgets ------------------------------------------------------------------

  /**
   * @description Remember the language of a widget request.
   * @param {string} lang - The language.
   */
  function rememberLanguage(lang) {
    if (!isLanguage(lang) || lang === language) return;
    const before = textLanguage();
    language = lang;
    gladys
      .setConfig({ [INTERNAL_KEYS.language]: lang })
      .catch((err) => logger.warn(`Unable to store the language: ${err.message}`));
    if (textLanguage() !== before) {
      track(publishDiscovery(), 'Discovery');
      list().forEach((model) => track(publishStates(model), 'States'));
    }
  }

  /**
   * @description The inverter of a widget (its setting, else the first).
   * @param {object} [settings] - The widget settings.
   * @returns {object|null} The inverter.
   */
  function widgetInverter(settings) {
    const key = settings?.inverter;
    if (key && models.has(key)) return models.get(key);
    return list().find((m) => m.connected) ?? list()[0] ?? null;
  }

  gladys.onWidgetGet(WIDGETS.LIVE, async ({ language: lang, settings } = {}) => {
    rememberLanguage(lang);
    return buildLiveWidget({
      model: widgetInverter(settings),
      language: isLanguage(lang) ? lang : textLanguage(),
      now: now(),
    });
  });

  gladys.onWidgetGet(WIDGETS.TODAY, async ({ language: lang, settings } = {}) => {
    rememberLanguage(lang);
    return buildTodayWidget({
      model: widgetInverter(settings),
      language: isLanguage(lang) ? lang : textLanguage(),
    });
  });

  // --- Devices and configuration --------------------------------------------------

  gladys.onSetValue(async (device, feature) => {
    throw new Error(`Read-only feature: ${feature.external_id}`);
  });

  gladys.onScanRequest(async () => {
    await findInverters();
    await Promise.all(list().map((model) => readInverter(model, { force: true })));
    await publishDiscovery({ force: true });
  });

  gladys.onDeviceCreated(async (device) => {
    const model = models.get(device.external_id);
    if (!model) return;
    // States sent before the device existed were dropped by Gladys.
    await publishStates(model);
    refreshWidgets();
  });

  gladys.onDeviceUpdated(async (device) => {
    const model = models.get(device.external_id);
    if (model) await publishStates(model);
  });

  gladys.onConfigUpdated(async (raw) => {
    const previous = { ...config, language: textLanguage() };
    config = normalizeConfig(raw);
    language = readLanguage(raw, language);
    if (textLanguage() !== previous.language) {
      await publishDiscovery();
      for (const model of list()) await publishStates(model);
    }
    if (JSON.stringify(config.inverters) !== JSON.stringify(previous.inverters)) {
      await findInverters();
      await Promise.all(list().map((model) => readInverter(model, { force: true })));
    }
    await reportStatus();
    refreshWidgets();
  });

  gladys.on('connected', async () => {
    const raw = gladys.config ?? {};
    config = normalizeConfig(raw);
    language = readLanguage(raw, language);
    lastStatus = null;
    lastDiscovery = null;
    const startup = findInverters().then(() =>
      Promise.all(list().map((model) => readInverter(model, { force: true }))),
    );
    track(startup, 'Start-up');
    await startup;
    if (tickMs > 0 && timer === null) {
      timer = setInterval(() => track(tick(), 'Tick'), tickMs);
      timer.unref?.();
    }
  });

  const stop = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  gladys.handleShutdown(async (signal) => {
    logger.info(`Received ${signal} -> graceful shutdown`);
    stop();
    state.save();
  });

  return {
    tick,
    stop,
    state,
    findInverters,
    readInverter,
    models: () => list(),
    model: (key) => models.get(key) ?? null,
    idle: async () => {
      while (pending.size > 0 || finding) {
        await Promise.all([...pending, finding]);
      }
    },
  };
}

export {
  ACTIONS,
  TICK_MS,
  ENERGY_EVERY_MS,
  IDENTITY_EVERY_MS,
  LOST_AFTER_FAILURES,
  RETRY_MS,
  TRIGGERS,
  createApp,
};
