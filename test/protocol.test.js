// The frames of the RCT Power protocol, checked against the examples of the
// protocol document (version 1.14): CRC, escaping, parsing in pieces, plant
// and long frames, broken frames, decoding of each type.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  crc16,
  readFrame,
  encodeFrame,
  FrameParser,
  decodeValue,
  encodeValue,
  COMMANDS,
} from '../src/protocol.js';

const hex = (buffer) => Buffer.from(buffer).toString('hex');

test('the two READ examples of the document, byte for byte (CRC and escaping)', () => {
  // "Request battery power, ID = 0x400F015B".
  assert.equal(hex(readFrame(0x400f015b)), '2b0104400f015b58b4');
  // "Request inverters AC power, ID = 0xDB2D69AE": the 0x2D of the id is
  // escaped, and only counted once in the CRC.
  assert.equal(hex(readFrame(0xdb2d69ae)), '2b0104db2d2d69ae55ab');
});

test('CRC: odd lengths are padded with one zero byte', () => {
  const odd = [0x02, 0x05, 0x3e, 0x21, 0x5f, 0x90, 0x55];
  assert.equal(crc16(odd), crc16([...odd, 0]));
  assert.notEqual(crc16(odd), crc16(odd.slice(0, 6)));
});

test('a response parsed byte by byte, after noise and a zero byte', () => {
  const frame = encodeFrame(COMMANDS.RESPONSE, 0x959930bf, { data: encodeValue('float', 0.5) });
  const parser = new FrameParser();
  const stream = Buffer.concat([Buffer.from([0x00, 0x13, 0x37, 0x00]), frame]);
  const frames = [];
  for (const byte of stream) frames.push(...parser.push(Buffer.from([byte])));
  assert.equal(frames.length, 1);
  assert.equal(frames[0].command, COMMANDS.RESPONSE);
  assert.equal(frames[0].id, 0x959930bf);
  assert.equal(decodeValue('float', frames[0].data), 0.5);
});

test("escaped '+' and '-' in the payload come back as they were", () => {
  const data = Buffer.from([0x2b, 0x2d, 0x2b, 0x00, 0x2d]);
  const frame = encodeFrame(COMMANDS.RESPONSE, 0x2b2d2b2d, { data });
  const [parsed] = new FrameParser().push(frame);
  assert.equal(parsed.id, 0x2b2d2b2d);
  assert.equal(hex(parsed.data), hex(data));
});

test('long responses (2-byte length) and plant frames (slave address)', () => {
  const text = 'x'.repeat(300);
  const long = encodeFrame(COMMANDS.LONG_RESPONSE, 0x7924abd9, {
    data: encodeValue('string', text),
  });
  const plant = encodeFrame(COMMANDS.RESPONSE, 0x400f015b, {
    data: encodeValue('float', -250),
    address: 0x0a0b0c0d,
  });
  const frames = new FrameParser().push(Buffer.concat([long, plant]));
  assert.equal(frames.length, 2);
  assert.equal(decodeValue('string', frames[0].data), text);
  assert.equal(frames[0].plant, false);
  assert.equal(frames[1].plant, true);
  assert.equal(frames[1].address, 0x0a0b0c0d);
  assert.equal(frames[1].command, COMMANDS.RESPONSE);
  assert.equal(decodeValue('float', frames[1].data), -250);
});

test('a broken CRC is dropped and counted; a cut frame is dropped at the next start', () => {
  const good = encodeFrame(COMMANDS.RESPONSE, 1, { data: encodeValue('uint32', 7) });
  const broken = Buffer.from(good);
  broken[broken.length - 1] ^= 0xff;
  const parser = new FrameParser();
  assert.deepEqual(parser.push(broken), []);
  assert.equal(parser.crcErrors, 1);
  const frames = parser.push(Buffer.concat([good.subarray(0, 5), good]));
  assert.equal(frames.length, 1);
  assert.equal(decodeValue('uint32', frames[0].data), 7);
  // An unknown command byte resets the parser.
  assert.deepEqual(parser.push(Buffer.from([0x2b, 0x77, 0x04, 1, 2, 3, 4, 0, 0])), []);
});

test('decoding: floats, integers by payload size, signed, bool, strings', () => {
  assert.equal(decodeValue('float', Buffer.from([0x7f, 0xc0, 0, 0])), null); // NaN
  assert.equal(decodeValue('float', Buffer.from([1, 2])), null);
  assert.equal(decodeValue('uint8', Buffer.from([13])), 13);
  assert.equal(decodeValue('enum', Buffer.from([0, 13])), 13);
  assert.equal(decodeValue('uint8', Buffer.from([0, 0, 1, 0])), 256);
  assert.equal(decodeValue('int32', encodeValue('int32', -5)), -5);
  assert.equal(decodeValue('int16', encodeValue('int16', -2)), -2);
  assert.equal(decodeValue('uint32', encodeValue('uint32', 0xffffffff)), 0xffffffff);
  assert.equal(decodeValue('uint32', Buffer.from([1, 2, 3])), null);
  assert.equal(decodeValue('bool', Buffer.from([2])), true);
  assert.equal(decodeValue('bool', Buffer.from([])), null);
  assert.equal(decodeValue('string', Buffer.from('Garage\0\0junk')), 'Garage');
  assert.equal(decodeValue('string', Buffer.from(' PS 6.0 ')), 'PS 6.0');
});
