# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - unreleased

### Added

- RCT Power inverters (Power Storage DC / AC, Power Inverter) read on your own network over the protocol RCT Power publishes for its Wi-Fi board (TCP port 8899): type the IP address, several inverters supported, kept in /data when they do not answer; a "Test the connection" button.
- One Gladys device per inverter, read only: state, faults, solar power (and per string), house consumption, signed grid power, battery level, charge and discharge power, battery status, solar production and house consumption of the day, solar, grid import, grid export and battery indexes, heat sink and battery temperatures. The second string and the battery follow the installation.
- Powers read every 30 seconds (10, 15, 30 or 60), energy counters every 5 minutes; only the changed states are sent.
- Scene triggers: inverter state changed, fault raised, fault cleared, off grid (power cut) or back, connection lost or back.
- Scene action: read the values now (powers, battery, energy of the day, self-sufficiency, state, faults, summary).
- Dashboard widgets: solar live (powers, battery, state, faults, off-grid mode) and solar today (energy of the day, self-sufficiency, self-consumption, battery health).
- English, French, German and Spanish everywhere: settings, devices, widgets, scenes and documentation.

[0.1.0]: https://github.com/William-De71/gladys-rct-power/releases/tag/v0.1.0
