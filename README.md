# Gladys RCT Power

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-rct-power?sort=semver)](https://github.com/William-De71/gladys-rct-power/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-rct-power/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-rct-power/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![RCT Power for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration for **RCT Power inverters** (Power Storage DC / AC, Power Inverter): solar production, house consumption, grid import and export, battery, energy counters, state and faults, read on your local network. Scenes react to faults, power cuts and state changes; two widgets show the live powers and the energy of the day.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Not affiliated with RCT Power GmbH. Written from the protocol document RCT Power publishes ("RCT Power Serial Communication Protocol", version 1.14), and tested against a made-up inverter that speaks that protocol; not yet against a real inverter.

## Features

- **Local, without account**: the protocol of the Wi-Fi board of the inverter (TCP port 8899), the one the RCT Power app uses. Type the IP address of the inverter; several inverters are supported.
- **Read only**: the integration never writes to the inverter.
- **One Gladys device per inverter**: state, faults, solar power (and per string), house consumption, grid power, battery level, charge and discharge, energy of the day, solar, grid and battery indexes, temperatures. Strings and battery features follow the installation.
- **Energy views**: the grid import and export indexes and the production index feed the energy of Gladys; the house is counted per day only, never twice with a Linky.
- **5 scene triggers**, **1 scene action** and **2 dashboard widgets** (below), a **Test the connection** button.
- Four languages everywhere: English, French, German, Spanish.

## How it works

![Architecture: the integration container reads the Wi-Fi board of the inverter on TCP port 8899 and publishes devices, states, events and widgets to Gladys (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[gladys-rct-power container]
  I -- "devices, changed states, scene events, widgets" --> G
  I -- "TCP 8899: READ frames, one short session per reading" --> R[RCT Power inverter Wi-Fi board]
  R -- "RESPONSE frames: powers, counters, state, faults" --> I
  S[(/data/state.json)] -- "inverters found" --> I
```

From the typed address to a scene:

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant R as Inverter
  U->>G: Inverter addresses: 192.168.1.50
  G->>I: configuration
  I->>R: READ inverter_sn, android_description, battery.bms_sn…
  R-->>I: RESPONSE (serial, name, battery)
  I->>G: discovered device
  U->>G: Discover, add the inverter
  loop every 30 s (energy every 5 min)
    I->>R: READ powers, state, faults, battery.soc…
    R-->>I: RESPONSE frames
    I->>G: changed states
  end
  R-->>I: prim_sm.island_flag = 1 (power cut)
  I->>G: event island_mode_changed (started)
```

### Transport

Local only: the Wi-Fi board of the inverter on TCP port 8899 of your network. No data leaves your network.

## Devices and features

| Feature                         | Category / type                               | Unit |
| ------------------------------- | --------------------------------------------- | ---- |
| State, Faults                   | `text` / `text`                               | —    |
| Solar power (string A, B)       | `energy-production-sensor` / power            | W    |
| House consumption               | `energy-sensor` / power                       | W    |
| Grid power                      | `grid-sensor` / power (signed)                | W    |
| Battery level                   | `battery-storage` / battery-level             | %    |
| Battery charge, discharge       | `battery-storage` / charge-, discharge-power  | W    |
| Battery status                  | `text` / `text`                               | —    |
| Solar production today          | `energy-production-sensor` / daily-production | kWh  |
| House consumption today         | `energy-sensor` / index-today                 | kWh  |
| Solar production index          | `energy-production-sensor` / index            | kWh  |
| Grid import, export index       | `grid-sensor` / input-, output-index          | kWh  |
| Battery charge, discharge index | `battery-storage` / charge-, discharge-index  | kWh  |
| Heat sink, battery temperature  | `device-temperature-sensor` / decimal         | °C   |

Every feature is read-only. The grid power is positive when drawing from the grid and negative when feeding in. The second string and the battery features only exist when the inverter has them.

## Scene triggers, actions and widgets

![Generated illustration of the two widgets: the live powers with the state and the faults, and the energy of the day with the battery health — not a screenshot](docs/assets/widgets.en.png)

| Kind    | Key                      | Use                                                          |
| ------- | ------------------------ | ------------------------------------------------------------ |
| Trigger | `inverter_state_changed` | New and previous state (filter on the new one)               |
| Trigger | `fault_raised`           | A fault of the manufacturer's table appears (number, text)   |
| Trigger | `fault_cleared`          | It goes away                                                 |
| Trigger | `island_mode_changed`    | Off grid on the battery (power cut), or back                 |
| Trigger | `connection_changed`     | No answer three readings in a row (lost), or back            |
| Action  | `read_values`            | Powers, battery, energy of the day, state, faults, a summary |
| Widget  | `live`                   | Live powers, battery, state, faults, off-grid mode           |
| Widget  | `today`                  | Energy of the day, self-sufficiency, battery health          |

Examples: when the battery is above 95 % and the solar power above 2,000 W → start the water heater; when the inverter goes off grid → send "Power cut" to your phone; when a fault is raised → send `{{triggerEvent.data.fault_text}}`.

## Requirements

- Gladys Assistant **5.3.0** or later (older instances cannot install it).
- An RCT Power inverter on the same network as Gladys, with a fixed IP address.

## Installation

- **From the store**: Integrations → RCT Power → Install.
- **From the repository URL**: Integrations → external integration → `https://github.com/William-De71/gladys-rct-power`.
- **Developer mode**: run `npm start` with the variables given by Gladys (see Development).

## Configuration

| Field or button       | Default   | Meaning                                                     |
| --------------------- | --------- | ----------------------------------------------------------- |
| Inverter addresses    | —         | `192.168.1.50`, several separated by commas, port 8899      |
| Reading interval      | 30 s      | 10, 15, 30 or 60 s for the powers; counters every 5 minutes |
| Language of the texts | automatic | Feature names, states and the texts given to scenes         |
| Test the connection   | —         | Reads each inverter and shows what it answers               |

## Usage

1. Type the address of the inverter, then press **Test the connection** (Integrations → RCT Power → Configuration).
2. **Discover**, then add the inverter.
3. Add the **Solar live** and **Solar today** widgets to a dashboard.
4. Write your scenes: a fault or a power cut on your phone, the water heater on solar surplus.

## Development

```bash
npm install
npm test                       # node --test, only 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
node scripts/fake-inverter.mjs # a made-up inverter on 127.0.0.1:8899
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR` (given by Gladys in developer mode), and the integration reads `TZ` (first guess of the language). `DEBUG=gladys-integration-sdk` shows the SDK logs. Without an inverter, `node scripts/fake-inverter.mjs` answers like one on port 8899: type `127.0.0.1` in "Inverter addresses".

The tests cover the frames against the examples of the protocol document (CRC, escaping, long and plant frames, broken frames, every type), the TCP client against the made-up inverter on 127.0.0.1 (foreign frames, silent objects, an inverter that stops answering, one session at a time, addresses), the devices (fields Discovery requires, category / type pairs, signs and units, strings and battery), the widgets (`validateWidgetContent`), the manifest, the four languages, the release script, and the whole integration against the fake Gladys of the SDK (states, schedule, triggers, a lost inverter, the action, the button, restart). `test/structure.test.js` freezes every key users store.

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys and of the integration, the model and firmware of the inverter, the result of "Test the connection" and the logs of the integration.

## Contributing

Issues and pull requests are welcome. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every external id and stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The protocol of the inverter has no password: anyone on your network can read it, with or without Gladys. Keep the inverter on your local network and never open port 8899 to the Internet. The integration never writes to the inverter.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (the address and "Test the connection"), `discovery.png` (the inverter found), `device.png` (its features at noon), `scene.png` (a power cut sent to the phone).

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). The protocol comes from the document published by RCT Power GmbH; no code was copied. RCT Power is a trademark of RCT Power GmbH, named here only to say which inverters the integration works with. Thanks to the Gladys documentation and SDK.
