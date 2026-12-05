// -----------------------------------------------------------------------------
// The TCP client of an RCT Power inverter (Wi-Fi board, port 8899).
//
// A reading is a short session: connect, send one READ per object and wait
// for its RESPONSE, close. Only one session per inverter at a time: the
// firmware handles concurrent connections badly, and the RCT Power app may
// also be connected. Frames that are not the answer (another object, frames
// meant for the app, plant frames) are ignored. An object that does not
// answer in time is left out; several in a row end the session.
// -----------------------------------------------------------------------------

import net from 'node:net';
import { readFrame, FrameParser, decodeValue, COMMANDS } from './protocol.js';
import { OBJECTS } from './objects.js';

const DEFAULT_PORT = 8899;
const CONNECT_TIMEOUT_MS = 10 * 1000;
const READ_TIMEOUT_MS = 2000;
const MAX_MISSES_IN_A_ROW = 4;

/**
 * @description The addresses typed in the configuration.
 * @param {string|string[]} raw - "192.168.1.50, rct.local:8899".
 * @returns {Array<{host: string, port: number}>} The addresses, without duplicates.
 * @example
 * parseAddresses('192.168.1.50'); // -> [{ host: '192.168.1.50', port: 8899 }]
 */
function parseAddresses(raw) {
  const items = Array.isArray(raw) ? raw : String(raw ?? '').split(/[,;\s]+/);
  const seen = new Map();
  for (const item of items) {
    let text = String(item ?? '')
      .trim()
      .toLowerCase()
      .replace(/^[a-z]+:\/\//, '')
      .replace(/\/.*$/, '');
    if (!text) continue;
    let port = DEFAULT_PORT;
    const bracket = text.match(/^\[([^\]]+)\](?::(\d+))?$/);
    if (bracket) {
      text = bracket[1];
      if (bracket[2]) port = Number(bracket[2]);
    } else {
      const parts = text.split(':');
      if (parts.length === 2 && /^\d+$/.test(parts[1])) {
        text = parts[0];
        port = Number(parts[1]);
      }
    }
    if (!/^[a-z0-9.:_-]+$/.test(text) || port < 1 || port > 65535) continue;
    seen.set(`${text}:${port}`, { host: text, port });
  }
  return [...seen.values()];
}

/**
 * @description An error about the inverter, with a short code for the user.
 */
class RctError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'RctError';
    this.code = code;
  }
}

/**
 * @description Create a client.
 * @param {object} [options] - Options.
 * @param {Function} [options.connect] - `(port, host) => socket` (tests).
 * @param {number} [options.connectTimeoutMs] - Connection timeout.
 * @param {number} [options.readTimeoutMs] - Timeout of one object.
 * @param {number} [options.maxMisses] - Unanswered objects in a row before giving up.
 * @returns {{ read: Function }} The client.
 */
function createRctClient({
  connect = (port, host) => net.connect({ port, host }),
  connectTimeoutMs = CONNECT_TIMEOUT_MS,
  readTimeoutMs = READ_TIMEOUT_MS,
  maxMisses = MAX_MISSES_IN_A_ROW,
} = {}) {
  // "host:port" -> promise of the running session.
  const locks = new Map();

  /**
   * @description Open a socket, or fail after the timeout.
   * @param {{host: string, port: number}} address - The inverter.
   * @returns {Promise<object>} The socket.
   */
  function open(address) {
    return new Promise((resolve, reject) => {
      const socket = connect(address.port, address.host);
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new RctError(`No connection to ${address.host}:${address.port}`, 'timeout'));
      }, connectTimeoutMs);
      socket.once('connect', () => {
        clearTimeout(timer);
        socket.setNoDelay?.(true);
        resolve(socket);
      });
      socket.once('error', (err) => {
        clearTimeout(timer);
        socket.destroy();
        const code = ['ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ENOTFOUND', 'EAI_AGAIN'];
        reject(
          new RctError(
            `${address.host}:${address.port}: ${err.code ?? err.message}`,
            code.includes(err.code) ? err.code.toLowerCase() : 'error',
          ),
        );
      });
    });
  }

  /**
   * @description One session: read the objects one by one.
   * @param {{host: string, port: number}} address - The inverter.
   * @param {string[]} names - The objects (keys of OBJECTS).
   * @returns {Promise<{values: object, missing: string[]}>} The values read.
   */
  async function session(address, names) {
    const socket = await open(address);
    const parser = new FrameParser();
    let waiting = null; // { id, resolve }
    let closed = null;
    socket.on('data', (chunk) => {
      for (const frame of parser.push(chunk)) {
        if (
          waiting &&
          !frame.plant &&
          frame.id === waiting.id &&
          (frame.command === COMMANDS.RESPONSE || frame.command === COMMANDS.LONG_RESPONSE)
        ) {
          const done = waiting;
          waiting = null;
          done.resolve(frame);
        }
      }
    });
    socket.on('error', (err) => {
      closed = err;
      waiting?.resolve(null);
    });
    socket.on('close', () => {
      closed ??= new Error('closed by the inverter');
      waiting?.resolve(null);
    });

    const ask = (id) =>
      new Promise((resolve) => {
        const timer = setTimeout(() => {
          waiting = null;
          resolve(null);
        }, readTimeoutMs);
        waiting = {
          id,
          resolve: (frame) => {
            clearTimeout(timer);
            resolve(frame);
          },
        };
        socket.write(readFrame(id));
      });

    const values = {};
    const missing = [];
    let misses = 0;
    try {
      for (const name of names) {
        const object = OBJECTS[name];
        if (!object) throw new Error(`Unknown object ${name}`);
        if (closed) throw new RctError(`${address.host}: ${closed.message}`, 'closed');
        const frame = await ask(object.id);
        const value = frame ? decodeValue(object.type, frame.data) : null;
        if (value === null) {
          missing.push(name);
          misses += 1;
          if (misses >= maxMisses) {
            throw new RctError(`${address.host}:${address.port} stopped answering`, 'no_answer');
          }
        } else {
          misses = 0;
          values[name] = value;
        }
      }
    } finally {
      socket.destroy();
    }
    if (Object.keys(values).length === 0 && names.length > 0) {
      throw new RctError(
        `${address.host}:${address.port} answered nothing: is it an RCT Power inverter?`,
        'no_answer',
      );
    }
    return { values, missing };
  }

  /**
   * @description Read objects of an inverter, one session at a time.
   * @param {{host: string, port: number}} address - The inverter.
   * @param {string[]} names - The objects.
   * @returns {Promise<{values: object, missing: string[]}>} The values read.
   */
  function read(address, names) {
    const key = `${address.host}:${address.port}`;
    const before = locks.get(key) ?? Promise.resolve();
    const run = before.catch(() => {}).then(() => session(address, names));
    const settled = run.catch(() => {});
    locks.set(key, settled);
    settled.then(() => {
      if (locks.get(key) === settled) locks.delete(key);
    });
    return run;
  }

  return { read };
}

export {
  DEFAULT_PORT,
  CONNECT_TIMEOUT_MS,
  READ_TIMEOUT_MS,
  MAX_MISSES_IN_A_ROW,
  RctError,
  parseAddresses,
  createRctClient,
};
