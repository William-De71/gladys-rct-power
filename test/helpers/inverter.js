// A made-up RCT Power inverter for the tests and for trying the integration
// without one (scripts/fake-inverter.mjs): a TCP server on 127.0.0.1 that
// answers READ frames as the protocol document describes, with the values of
// a Power Storage DC with a battery on a sunny noon. It also sends what a
// real Wi-Fi board may send: a zero byte before a frame, frames meant for
// another client, '+' and '-' escaped in the payload.

import net from 'node:net';
import { encodeFrame, encodeValue, FrameParser, COMMANDS } from '../../src/protocol.js';
import { OBJECTS, BY_ID } from '../../src/objects.js';

const SERIAL = '0046A2440123';

/**
 * @description The values of a sunny noon (protocol units: W, Wh, 0..1).
 * @returns {object} name -> value.
 */
function noonValues() {
  return {
    inverter_sn: SERIAL,
    android_description: 'Garage',
    svnversion: 'RCT-6058',
    'dc_conv.dc_conv_struct[0].enabled': true,
    'dc_conv.dc_conv_struct[1].enabled': true,
    'battery.bms_sn': '0181A1910456',
    'power_mng.n_batteries': 1,
    'buf_v_control.power_reduction_max_solar': 9800,
    'dc_conv.dc_conv_struct[0].p_dc': 2412.6,
    'dc_conv.dc_conv_struct[1].p_dc': 1873.2,
    'g_sync.p_ac_sum_lp': 3150,
    'g_sync.p_ac_load_sum_lp': 812.4,
    'g_sync.p_ac_grid_sum_lp': -1530.8,
    'prim_sm.state': 13,
    'prim_sm.island_flag': 0,
    'fault[0].flt': 0,
    'fault[1].flt': 0,
    'fault[2].flt': 0,
    'fault[3].flt': 0,
    'g_sync.p_acc_lp': -1104.5,
    'battery.soc': 0.764,
    'battery.bat_status': 8,
    'energy.e_dc_day[0]': 9120,
    'energy.e_dc_day[1]': 7030,
    'energy.e_dc_total[0]': 18234567,
    'energy.e_dc_total[1]': 14012345,
    'energy.e_ac_day': 14850,
    'energy.e_load_day': 6240,
    'energy.e_load_total': 21456789,
    'energy.e_grid_feed_day': -6810,
    'energy.e_grid_load_day': 1450,
    'energy.e_grid_feed_total': -15678901,
    'energy.e_grid_load_total': 6789012,
    'db.temp1': 41.3,
    'grid_pll[0].f': 50.01,
    'battery.stored_energy': 5123456,
    'battery.used_energy': 4876543,
    'battery.soh': 0.97,
    'battery.temperature': 23.4,
    'battery.cycles': 812,
    'battery.soc_target': 0.97,
    'power_mng.soc_min': 0.07,
    'power_mng.soc_max': 0.97,
  };
}

// The PDF table types, as the fake encodes them (t_enum and t_uint8 values
// travel on one byte here, like prim_sm.state on a real board).
const wireType = (type) => (type === 'uint8' ? 'uint8' : type);

/**
 * @description Start a fake inverter.
 * @param {object} [options] - Options.
 * @param {object} [options.values] - name -> value (noonValues() by default).
 * @param {number} [options.port] - The port (0: any free port).
 * @param {string} [options.host] - The address to listen on.
 * @param {boolean} [options.chatty] - Send noise and foreign frames.
 * @returns {Promise<object>} `{ port, values, silent, requests, close }`.
 */
async function startFakeInverter({
  values = noonValues(),
  port = 0,
  host = '127.0.0.1',
  chatty = true,
} = {}) {
  const fake = {
    values,
    // Names that get no answer (an object the firmware does not know).
    silent: new Set(),
    // Every READ received, as object names.
    requests: [],
    // Connections accepted.
    connections: 0,
    // When true, refuse the next connections (switched off).
    down: false,
  };
  const sockets = new Set();
  const server = net.createServer((socket) => {
    if (fake.down) {
      socket.destroy();
      return;
    }
    fake.connections += 1;
    socket.setNoDelay(true);
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    const parser = new FrameParser();
    socket.on('data', (chunk) => {
      for (const frame of parser.push(chunk)) {
        if (frame.command !== COMMANDS.READ) continue;
        const object = BY_ID.get(frame.id);
        const name = object?.name ?? `0x${frame.id.toString(16)}`;
        fake.requests.push(name);
        if (!object || fake.silent.has(name) || !(name in fake.values)) continue;
        const data = encodeValue(wireType(OBJECTS[name].type), fake.values[name]);
        const parts = [];
        if (chatty) {
          // A zero byte before a frame, and a frame for another client.
          parts.push(Buffer.from([0]));
          const foreign = name === 'grid_pll[0].f' ? 'db.temp1' : 'grid_pll[0].f';
          parts.push(
            encodeFrame(COMMANDS.RESPONSE, OBJECTS[foreign].id, {
              data: encodeValue('float', 12.5),
            }),
          );
        }
        parts.push(
          encodeFrame(data.length > 251 ? COMMANDS.LONG_RESPONSE : COMMANDS.RESPONSE, frame.id, {
            data,
          }),
        );
        const bytes = Buffer.concat(parts);
        // Split in two writes: frames do not arrive whole.
        const cut = Math.floor(bytes.length / 2);
        socket.write(bytes.subarray(0, cut));
        socket.write(bytes.subarray(cut));
      }
    });
  });
  await new Promise((resolve) => server.listen(port, host, resolve));
  fake.port = server.address().port;
  fake.host = host;
  fake.close = () =>
    new Promise((resolve) => {
      for (const socket of sockets) socket.destroy();
      server.close(() => resolve());
    });
  return fake;
}

export { SERIAL, noonValues, startFakeInverter };
