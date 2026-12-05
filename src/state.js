// -----------------------------------------------------------------------------
// What the integration remembers across restarts, in /data/state.json (mode
// 0600, the only writable place of the container): the inverters found
// (device key → { id, name, host, port, serial, hasBattery, stringA, stringB,
// seenAt }), so a restart creates them even while they do not answer
// (night, Wi-Fi). A missing or unreadable file is an
// empty state.
// -----------------------------------------------------------------------------

import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const DEFAULT_PATH = '/data/state.json';

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * @description Create the store.
 * @param {object} [options] - Options.
 * @param {string|null} [options.path] - The file (null: memory only, tests).
 * @param {object} [options.logger] - Logger.
 * @returns {object} The store.
 */
function createState({ path = DEFAULT_PATH, logger = null } = {}) {
  let inverters = {};
  let dirty = false;

  if (path) {
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8'));
      inverters = isObject(parsed?.inverters) ? parsed.inverters : {};
    } catch (err) {
      if (err.code !== 'ENOENT') logger?.warn(`Unreadable ${path}, starting afresh`);
    }
  }

  return {
    /** @returns {Array<object>} The inverters known, with their key. */
    inverters: () => Object.entries(inverters).map(([key, inverter]) => ({ key, ...inverter })),
    /**
     * @param {string} key - The device external id.
     * @param {object} inverter - `{ id, name, host, port, serial, seenAt }`.
     */
    setInverter(key, inverter) {
      if (JSON.stringify(inverters[key]) === JSON.stringify(inverter)) return;
      inverters[key] = inverter;
      dirty = true;
    },
    /** @description Write the file when something changed (atomically). */
    save() {
      if (!dirty || !path) return;
      try {
        mkdirSync(dirname(path), { recursive: true });
        const temporary = `${path}.tmp`;
        writeFileSync(temporary, JSON.stringify({ inverters }), { mode: 0o600 });
        renameSync(temporary, path);
        dirty = false;
      } catch (err) {
        logger?.warn(`Unable to write ${path}: ${err.message}`);
      }
    },
  };
}

export { DEFAULT_PATH, createState };
