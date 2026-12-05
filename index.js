// -----------------------------------------------------------------------------
// Entry point of the RCT Power external integration.
//
// Brings the RCT Power inverters (Power Storage DC / AC, Power Inverter) of
// the local network into Gladys, over the protocol of their Wi-Fi board (TCP
// port 8899), read only:
//   - devices: one per inverter (state, faults, solar, house and grid powers,
//     battery level and powers, energy of the day, energy indexes,
//     temperatures);
//   - scene triggers: state changed, fault raised or cleared, island mode
//     (power cut), connection lost or back;
//   - scene action: read the values now;
//   - dashboard widgets: live powers, energy of the day.
//
// This file only wires the SDK client: the handlers are in src/app.js.
//
// Environment variables provided by the Gladys supervisor:
//   GLADYS_HOST_API_URL / GLADYS_INTEGRATION_TOKEN / GLADYS_INTEGRATION_SELECTOR
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { createApp } from './src/app.js';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const gladys = new GladysIntegration();
createApp(gladys);

// --- Startup -----------------------------------------------------------------------
logger.info(`Starting the RCT Power integration ${version}...`);
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
