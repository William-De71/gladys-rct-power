// Widget contents for the generated illustrations, built by the real code of
// the integration: the app itself (src/app.js) and the real TCP client,
// wired to the fake Gladys of the SDK and the made-up inverter of the tests
// (test/helpers/inverter.js, on 127.0.0.1), a sunny noon on Saturday 5
// December 2026 in Paris: two strings, a battery charging, export to the
// grid. Never real data.
// Written as JSON for render.js: node gen.mjs <repo> <out.json>

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(join(repo, file)).href);
const { createApp } = await load('src/app.js');
const { LANGUAGES } = await load('src/i18n.js');
const { startFakeInverter } = await load('test/helpers/inverter.js');
const { createFakeGladys } = await import(
  pathToFileURL(join(repo, 'node_modules/@gladysassistant/integration-sdk/lib/testing.js')).href
);

const manifest = JSON.parse(readFileSync(join(repo, 'gladys-assistant-integration.json'), 'utf8'));
const WIDGET_KEYS = ['live', 'today'];
const T0 = Date.parse('2026-12-05T11:00:00Z');

const fake = await startFakeInverter();

/**
 * @description One language: the two widgets.
 * @param {string} language - Language.
 * @returns {Promise<object>} The widget contents.
 */
async function contents(language) {
  const clock = { now: T0 };
  const gladys = createFakeGladys({
    config: { language, inverters: `127.0.0.1:${fake.port}` },
  });
  const app = createApp(gladys, {
    now: () => clock.now,
    statePath: null,
    tickMs: 0,
    timezone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.idle();
  clock.now += 2 * 60 * 1000;
  const result = {};
  for (const key of WIDGET_KEYS) {
    result[key] = (await gladys.fake.widgetGet(key, { language, settings: {} })).data.content;
  }
  await gladys.fake.shutdown();
  return result;
}

const all = {};
for (const language of LANGUAGES) {
  all[language] = await contents(language);
}
await fake.close();

const card = (key) => {
  const widget = manifest.widgets.find((item) => item.key === key);
  return { icon: widget.icon, label: widget.label };
};
writeFileSync(
  out,
  JSON.stringify({
    contents: all,
    images: {},
    cards: Object.fromEntries(WIDGET_KEYS.map((key) => [key, card(key)])),
  }),
);
