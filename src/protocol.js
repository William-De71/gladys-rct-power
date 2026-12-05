// -----------------------------------------------------------------------------
// The RCT Power serial communication protocol (document version 1.14 of
// RCT Power GmbH), as spoken by the Wi-Fi board of the inverters on TCP port
// 8899. Written from the published document only.
//
// A frame:   '+' | command | length (1 byte, 2 for long commands)
//            | [address (4), plant commands only] | id (4) | data | CRC (2)
// - every value is big-endian (MSBF), floats are IEEE 754;
// - CRC-16 CCITT, polynomial 0x1021, seed 0xFFFF, over command, length,
//   [address,] id and data, padded with one zero byte when odd;
// - after the start byte, '+' (0x2B) and '-' (0x2D) are sent as '-' followed
//   by the byte: an unescaped '+' always starts a new frame.
// -----------------------------------------------------------------------------

const START = 0x2b;
const ESCAPE = 0x2d;

const COMMANDS = {
  READ: 0x01,
  WRITE: 0x02,
  LONG_WRITE: 0x03,
  RESPONSE: 0x05,
  LONG_RESPONSE: 0x06,
  READ_PERIODICALLY: 0x08,
  EXTENSION: 0x3c,
};
// Bit 6 marks the plant commands (a slave addressed through the master).
const PLANT_BIT = 0x40;
const LONG_COMMANDS = new Set([COMMANDS.LONG_WRITE, COMMANDS.LONG_RESPONSE]);
const KNOWN_COMMANDS = new Set([0x01, 0x02, 0x03, 0x05, 0x06, 0x08]);
// A frame never carries more than this (long responses: strings, logs).
const MAX_DATA = 4096;

/**
 * @description CRC-16 CCITT of the protocol (0x1021, seed 0xFFFF, zero
 * padding to an even length).
 * @param {Uint8Array|number[]} bytes - Command, length, [address,] id, data.
 * @returns {number} The CRC.
 * @example
 * crc16([0x01, 0x04, 0x40, 0x0f, 0x01, 0x5b]); // -> 0x58b4
 */
function crc16(bytes) {
  let crc = 0xffff;
  const feed = (byte) => {
    for (let i = 0; i < 8; i += 1) {
      const bit = ((byte >> (7 - i)) & 1) === 1;
      const c15 = ((crc >> 15) & 1) === 1;
      crc = (crc << 1) & 0xffff;
      if (c15 !== bit) crc ^= 0x1021;
    }
  };
  for (const byte of bytes) feed(byte);
  if (bytes.length % 2 === 1) feed(0);
  return crc;
}

/**
 * @description Escape '+' and '-' after the start byte.
 * @param {number[]} body - Command to CRC.
 * @returns {number[]} The escaped bytes.
 */
function escape(body) {
  const out = [];
  for (const byte of body) {
    if (byte === START || byte === ESCAPE) out.push(ESCAPE);
    out.push(byte);
  }
  return out;
}

const u32 = (value) => [
  (value >>> 24) & 0xff,
  (value >>> 16) & 0xff,
  (value >>> 8) & 0xff,
  value & 0xff,
];

/**
 * @description A frame ready to send.
 * @param {number} command - The command (READ…).
 * @param {number} id - The object id.
 * @param {object} [options] - Options.
 * @param {Uint8Array|number[]} [options.data] - The payload.
 * @param {number|null} [options.address] - The slave address (plant command).
 * @returns {Buffer} The bytes.
 * @example
 * encodeFrame(COMMANDS.READ, 0x400f015b); // 2b 01 04 40 0f 01 5b 58 b4
 */
function encodeFrame(command, id, { data = [], address = null } = {}) {
  const cmd = address === null ? command : command | PLANT_BIT;
  const payload = [...(address === null ? [] : u32(address)), ...u32(id >>> 0), ...data];
  const long = LONG_COMMANDS.has(command);
  const length = long ? [(payload.length >> 8) & 0xff, payload.length & 0xff] : [payload.length];
  if (!long && payload.length > 0xff) throw new RangeError('Frame too long for a short command');
  const body = [cmd, ...length, ...payload];
  const crc = crc16(body);
  return Buffer.from([START, ...escape([...body, (crc >> 8) & 0xff, crc & 0xff])]);
}

/**
 * @description A READ request for an object.
 * @param {number} id - The object id.
 * @returns {Buffer} The frame.
 */
const readFrame = (id) => encodeFrame(COMMANDS.READ, id);

/**
 * @description An incremental parser of received bytes: frames come out,
 * noise and broken frames are dropped (and counted).
 */
class FrameParser {
  constructor() {
    this.reset();
    this.crcErrors = 0;
  }

  reset() {
    this.buffer = null; // unescaped bytes after '+', or null outside a frame
    this.escaping = false;
    this.needed = null; // the total length of the body once known
  }

  /**
   * @description Feed bytes; return the complete frames.
   * @param {Uint8Array} chunk - Received bytes.
   * @returns {Array<{command: number, plant: boolean, address: number|null, id: number, data: Buffer}>} Frames.
   */
  push(chunk) {
    const frames = [];
    for (const byte of chunk) {
      if (this.buffer === null) {
        if (byte === START) this.buffer = [];
        continue;
      }
      if (this.escaping) {
        this.escaping = false;
      } else if (byte === ESCAPE) {
        this.escaping = true;
        continue;
      } else if (byte === START) {
        // An unescaped start byte: the frame before was cut, start again.
        this.reset();
        this.buffer = [];
        continue;
      }
      this.buffer.push(byte);
      const frame = this.advance();
      if (frame) frames.push(frame);
    }
    return frames;
  }

  advance() {
    const b = this.buffer;
    if (b.length === 1) {
      const base = b[0] & ~PLANT_BIT;
      if (!KNOWN_COMMANDS.has(base)) {
        this.reset();
        return null;
      }
    }
    const command = b[0];
    const base = command & ~PLANT_BIT;
    const long = LONG_COMMANDS.has(base);
    const lengthBytes = long ? 2 : 1;
    if (this.needed === null && b.length === 1 + lengthBytes) {
      const length = long ? (b[1] << 8) | b[2] : b[1];
      const plant = (command & PLANT_BIT) !== 0;
      if (length < (plant ? 8 : 4) || length > MAX_DATA) {
        this.reset();
        return null;
      }
      this.needed = 1 + lengthBytes + length + 2;
    }
    if (this.needed === null || b.length < this.needed) return null;
    const body = b.slice(0, this.needed - 2);
    const received = (b[this.needed - 2] << 8) | b[this.needed - 1];
    this.reset();
    if (crc16(body) !== received) {
      this.crcErrors += 1;
      return null;
    }
    const plant = (command & PLANT_BIT) !== 0;
    let offset = 1 + lengthBytes;
    let address = null;
    if (plant) {
      address = Buffer.from(body.slice(offset, offset + 4)).readUInt32BE(0);
      offset += 4;
    }
    const id = Buffer.from(body.slice(offset, offset + 4)).readUInt32BE(0);
    return {
      command: base,
      plant,
      address,
      id,
      data: Buffer.from(body.slice(offset + 4)),
    };
  }
}

/**
 * @description Decode the payload of a response with the type of its object
 * (t_float, t_uint8…, t_bool, t_enum, t_string). Integers follow the size of
 * the payload, as the document gives no size for t_enum.
 * @param {string} type - The type of the table of ids.
 * @param {Buffer} data - The payload.
 * @returns {number|boolean|string|null} The value, null when it does not fit.
 */
function decodeValue(type, data) {
  if (!Buffer.isBuffer(data)) data = Buffer.from(data ?? []);
  switch (type) {
    case 'float': {
      if (data.length !== 4) return null;
      const value = data.readFloatBE(0);
      return Number.isFinite(value) ? value : null;
    }
    case 'bool':
      return data.length >= 1 ? data[0] !== 0 : null;
    case 'string': {
      const end = data.indexOf(0);
      return (
        data
          .subarray(0, end === -1 ? data.length : end)
          .toString('utf8')
          // Control characters and undecodable bytes are dropped.
          .split('')
          .filter((char) => char.charCodeAt(0) >= 0x20 && char !== '�')
          .join('')
          .trim()
      );
    }
    default: {
      const signed = type.startsWith('int');
      if (data.length === 1) return signed ? data.readInt8(0) : data.readUInt8(0);
      if (data.length === 2) return signed ? data.readInt16BE(0) : data.readUInt16BE(0);
      if (data.length === 4) return signed ? data.readInt32BE(0) : data.readUInt32BE(0);
      return null;
    }
  }
}

/**
 * @description Encode a value for a response (the fake inverter of the tests
 * and the documentation tools).
 * @param {string} type - The type.
 * @param {number|boolean|string} value - The value.
 * @returns {Buffer} The payload.
 */
function encodeValue(type, value) {
  switch (type) {
    case 'float': {
      const out = Buffer.alloc(4);
      out.writeFloatBE(Number(value), 0);
      return out;
    }
    case 'bool':
      return Buffer.from([value ? 1 : 0]);
    case 'string':
      return Buffer.concat([Buffer.from(String(value), 'utf8'), Buffer.from([0])]);
    case 'uint8':
    case 'enum8':
      return Buffer.from([Number(value) & 0xff]);
    case 'int8': {
      const out = Buffer.alloc(1);
      out.writeInt8(Number(value), 0);
      return out;
    }
    case 'uint16':
    case 'enum': {
      const out = Buffer.alloc(2);
      out.writeUInt16BE(Number(value), 0);
      return out;
    }
    case 'int16': {
      const out = Buffer.alloc(2);
      out.writeInt16BE(Number(value), 0);
      return out;
    }
    case 'int32': {
      const out = Buffer.alloc(4);
      out.writeInt32BE(Number(value), 0);
      return out;
    }
    default: {
      const out = Buffer.alloc(4);
      out.writeUInt32BE(Number(value) >>> 0, 0);
      return out;
    }
  }
}

export {
  START,
  ESCAPE,
  COMMANDS,
  PLANT_BIT,
  crc16,
  encodeFrame,
  readFrame,
  FrameParser,
  decodeValue,
  encodeValue,
};
