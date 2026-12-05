// A made-up RCT Power inverter on 127.0.0.1:8899 (or the port given), to try
// the integration without one: the fake of the tests, answering READ frames
// with the values of a sunny noon. Never real data.
//   node scripts/fake-inverter.mjs [port]

import { startFakeInverter } from '../test/helpers/inverter.js';

const port = Number(process.argv[2] ?? 8899);
const fake = await startFakeInverter({ port });
console.log(`Made-up RCT Power inverter on 127.0.0.1:${fake.port} (Ctrl+C to stop)`);
process.on('SIGINT', async () => {
  await fake.close();
  process.exit(0);
});
