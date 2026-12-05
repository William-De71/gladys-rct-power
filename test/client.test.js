// The TCP client against the fake inverter on 127.0.0.1 (no other network):
// values, frames meant for others, silent objects, an inverter that stops
// answering, refused connections, one session at a time, addresses.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createRctClient, parseAddresses } from '../src/rct-client.js';
import { namesOf, GROUPS } from '../src/objects.js';
import { startFakeInverter, SERIAL } from './helpers/inverter.js';

const fast = () => createRctClient({ readTimeoutMs: 150, connectTimeoutMs: 1000 });

test('reads every object of every group, ignoring the frames meant for others', async () => {
  const fake = await startFakeInverter();
  try {
    const names = [
      ...namesOf(GROUPS.IDENTITY, true),
      ...namesOf(GROUPS.LIVE, true),
      ...namesOf(GROUPS.ENERGY, true),
    ];
    const { values, missing } = await fast().read({ host: fake.host, port: fake.port }, names);
    assert.deepEqual(missing, []);
    assert.equal(values.inverter_sn, SERIAL);
    assert.equal(values['prim_sm.state'], 13);
    assert.equal(values['dc_conv.dc_conv_struct[1].enabled'], true);
    assert.equal(values['battery.bat_status'], 8);
    // Each value is the answer, not the foreign frame sent before it (12.5).
    assert.equal(Math.round(values['db.temp1'] * 10), 413);
    assert.equal(Math.round(values['grid_pll[0].f'] * 100), 5001);
    assert.equal(fake.connections, 1);
    assert.deepEqual(fake.requests, names);
  } finally {
    await fake.close();
  }
});

test('an object without answer is left out; several in a row end the session', async () => {
  const fake = await startFakeInverter();
  try {
    fake.silent.add('svnversion');
    const one = await fast().read({ host: fake.host, port: fake.port }, [
      'inverter_sn',
      'svnversion',
      'android_description',
    ]);
    assert.deepEqual(one.missing, ['svnversion']);
    assert.equal(one.values.android_description, 'Garage');

    for (const name of Object.keys(fake.values)) fake.silent.add(name);
    await assert.rejects(
      fast().read({ host: fake.host, port: fake.port }, namesOf(GROUPS.LIVE, true)),
      (err) => err.code === 'no_answer',
    );
    await assert.rejects(
      fast().read({ host: fake.host, port: fake.port }, ['inverter_sn']),
      /answered nothing/,
    );
  } finally {
    await fake.close();
  }
});

test('a refused connection and an inverter that closes at once are errors', async () => {
  const fake = await startFakeInverter();
  const port = fake.port;
  fake.down = true;
  await assert.rejects(
    fast().read({ host: '127.0.0.1', port }, ['inverter_sn']),
    (err) => err.code === 'closed' || err.code === 'no_answer',
  );
  await fake.close();
  await assert.rejects(
    fast().read({ host: '127.0.0.1', port }, ['inverter_sn']),
    (err) => err.code === 'econnrefused',
  );
});

test('a connection that never opens times out', async () => {
  const client = createRctClient({
    connectTimeoutMs: 50,
    connect: () => {
      const socket = new net.Socket();
      return socket;
    },
  });
  await assert.rejects(client.read({ host: 'x', port: 1 }, ['inverter_sn']), /No connection/);
});

test('one session per inverter at a time', async () => {
  const fake = await startFakeInverter();
  let open = 0;
  let most = 0;
  const client = createRctClient({
    readTimeoutMs: 150,
    connect: (port, host) => {
      const socket = net.connect({ port, host });
      open += 1;
      most = Math.max(most, open);
      const destroy = socket.destroy.bind(socket);
      socket.destroy = (...args) => {
        open -= 1;
        return destroy(...args);
      };
      return socket;
    },
  });
  try {
    const where = { host: fake.host, port: fake.port };
    const results = await Promise.all([
      client.read(where, namesOf(GROUPS.LIVE, true)),
      client.read(where, ['inverter_sn']),
      client.read(where, ['battery.soc']),
    ]);
    assert.equal(results[1].values.inverter_sn, SERIAL);
    assert.equal(most, 1);
    assert.equal(fake.connections, 3);
  } finally {
    await fake.close();
  }
});

test('addresses: port 8899 by default, typed port, duplicates, junk', () => {
  assert.deepEqual(parseAddresses(' 192.168.1.50, 192.168.1.51:9000;rct.local 192.168.1.50 '), [
    { host: '192.168.1.50', port: 8899 },
    { host: '192.168.1.51', port: 9000 },
    { host: 'rct.local', port: 8899 },
  ]);
  assert.deepEqual(parseAddresses('tcp://10.0.0.2:8899/'), [{ host: '10.0.0.2', port: 8899 }]);
  assert.deepEqual(parseAddresses('[fd00::5]:8899'), [{ host: 'fd00::5', port: 8899 }]);
  assert.deepEqual(parseAddresses('bad_host!, 1.2.3.4:70000'), []);
  assert.deepEqual(parseAddresses(undefined), []);
});
