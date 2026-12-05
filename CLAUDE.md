# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** for **RCT Power inverters**
(Power Storage DC / AC, Power Inverter): a Node.js service (Node 22+, ESM, no
build step) that runs in its own sandboxed Docker container and talks to
Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js),
its only runtime dependency. It reads the inverters of the user's network
over the protocol RCT Power publishes for its Wi-Fi board ("RCT Power Serial
Communication Protocol", version 1.14, TCP port 8899), written from that
document. Transport: local. No discovery: the inverters do not announce
themselves, the user types their IP address. **Read only.**

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/app.test.js              # one file
DEBUG=gladys-integration-sdk npm test     # with the SDK debug logs
npm run coverage                          # tests with the coverage of node --test
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node scripts/fake-inverter.mjs [port]     # a made-up inverter on 127.0.0.1:8899
node .github/scripts/release.mjs next     # the version the next release would get
```

## Architecture

```
index.js                SDK wiring only (new GladysIntegration + createApp)
src/app.js              every handler, registered before connect(); the
                        addresses (typed, created devices), the identity read
                        that keys each inverter by its serial number, the
                        reading schedule (live / energy every 5 min /
                        identity every hour), triggers, the read_values action,
                        "Test the connection", widgets, lost inverters
src/protocol.js         the frames of the document: CRC-16 CCITT, escaping,
                        READ frames, an incremental parser (long and plant
                        frames, noise, broken CRC), decoding by type
src/rct-client.js       the TCP client: one short session per reading, one
                        session per inverter at a time, answers matched by id,
                        timeouts, addresses typed
src/objects.js          the objects read (ids and types of the table of the
                        document), the inverter states (table 12), the faults
                        (table 11), the battery status bits
src/inverter.js         the model of an inverter: identity, raw values, the
                        readings Gladys shows (signs, kWh, percent)
src/device.js           one Gladys device per inverter, its features and states
src/events.js           scene trigger and action keys, the changes between two
                        readings, the summary
src/widgets.js          live and today widgets
src/state.js            /data/state.json: the inverters found
src/config.js           configuration (addresses, reading interval, language)
src/i18n.js             runtime texts, en / fr / de / es
gladys-assistant-integration.json   manifest
docs/{en,fr,de,es}.md   user documentation, re-hosted by the store
docs/illustrations/     generated widget images (render.sh, gen.mjs, render.js)
test/helpers/inverter.js  a made-up inverter: a TCP server on 127.0.0.1 that
                        speaks the protocol (also scripts/fake-inverter.mjs)
.github/scripts/release.mjs   version, changelog, bump (tested in test/)
```

## Rules

- **Read only.** Nothing ever writes to the inverter: no WRITE frame is
  built outside the fake inverter of the tests (`test/manifest.test.js`
  checks it), no `onSetValue` command. A write feature would need a design
  of its own (flash wear, `com_service`), never a quick addition.
- **One session at a time** per inverter (`rct-client.js` queues them): the
  firmware handles concurrent clients badly. Keep the sessions short.
- **Protocol facts come from the RCT document** (ids, types, tables). Check
  any new object against its table of ids; never copy code from rctclient
  (GPL-3.0) or another library. The battery status bits and the sign of
  `energy.e_grid_feed_*` were cross-checked with the MIT Home Assistant
  integration.
- **Signs**: grid power positive = import; battery power positive =
  discharge (split into charge / discharge powers ≥ 0); grid feed-in
  counters are negative on the inverter, shown positive.
- **Energy**: only the grid import / export indexes and the production index
  are indexes. The house consumption is `energy-sensor` / `index-today`,
  never `index`, so a Linky or another meter is not counted twice.
- **External ids are forever**, and so is every key users store: the device
  external id `ext:<selector>:inverter:<serial lower-case>`, the feature keys
  (`status`, `faults`, `solar_power`, `solar_power_a`, `solar_power_b`,
  `house_power`, `grid_power`, `battery_level`, `battery_charge_power`,
  `battery_discharge_power`, `battery_status`, `solar_today`, `house_today`,
  `solar_index`, `grid_import_index`, `grid_export_index`,
  `battery_charge_index`, `battery_discharge_index`, `heat_sink_temperature`,
  `battery_temperature`), feature `category` / `type` / `unit` / `min` /
  `max` / `step`, the device params (`RCT_HOST`, `RCT_PORT`, `RCT_SERIAL`),
  the keys of `config_schema`, the select values, `actions`, the widgets and
  their `inverter` setting, the scene triggers (fields, options, variables)
  and the scene action (fields, outputs). `test/structure.test.js` compares
  them to `test/fixtures/discovery.baseline.json`: never update the baseline
  to make a test pass without a documented migration.
- **`should_poll` stays false**: the integration reads on its own clock (the
  reading interval, 30 s by default; energy every 5 minutes; identity every
  hour). `publishChangedStates` drops the unchanged states.
- **Scene events**: one per change between two readings, only for created
  devices, never at the first reading; `connection_changed` lost after three
  failed readings in a row.
- **Gladys does not pass DEBUG / LOG_LEVEL to the container**: never tell a
  store user to set them; "Test the connection" is the diagnostic button.
- **The container rootfs is read-only.** Write only under `/data`.
- **Four languages.** Every user-facing text (manifest, runtime messages in
  `src/i18n.js`, `docs/*.md`, README) exists in English, French, German and
  Spanish. `test/i18n.test.js` checks it. The fault descriptions stay the
  manufacturer's English texts.
- **Widget images.** After any change to the content of a widget, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  The version stays below 1.0.0 until the maintainer runs the Release workflow
  with `release-as: 1.0.0`.
- **Changelog.** Never edit CHANGELOG.md by hand, it is generated at the
  release. Write the PR title as the line the user will read.
- **Commits and PR titles** follow Conventional Commits, in English: `feat` ->
  minor, `fix` / `perf` -> patch, `!` or `BREAKING CHANGE:` -> major (minor
  below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build`
  release nothing.
- **Manifest.** Texts are objects `{ "en", "fr", "de", "es" }`; the catalog
  `description` holds 10 to 100 characters per language; the file stays under
  100 KB. `>=5.3.0`; no `countries`; no permission. Transport: `["local"]`.
- **CI smoke test.** `ci.yml` counts the features (20) and the states (20) of
  an inverter with a battery and two strings in the Docker image: update it
  with the features.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never leave 127.0.0.1.
