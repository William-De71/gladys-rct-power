# RCT Power

## Overview

This integration brings your **RCT Power inverter** (Power Storage DC, Power Storage AC, Power Inverter) into Gladys. It reads the solar production, the house consumption, the grid import and export, the battery (level, charge and discharge), the energy counters, the state of the inverter and its faults.

Typical uses: follow your installation on the dashboard, count the grid and solar energy in the energy views of Gladys, start the washing machine when the battery is full and the sun shines, be warned of a fault or of a power cut (the inverter goes off grid on its battery).

Everything stays on your network: Gladys talks to the Wi-Fi board of the inverter directly, with the protocol RCT Power publishes (the one the RCT Power app uses, TCP port 8899). No account, no cloud. The integration **only reads**: it never changes a setting of the inverter.

## Prerequisites

- Gladys Assistant 5.3.0 or later.
- An RCT Power inverter connected to the same network as Gladys (Wi-Fi set up with the RCT Power app).
- Its IP address: give it a fixed address in your router (DHCP reservation), so it does not change.

## Configuration

1. **Inverter addresses**: the IP address of the inverter, for example `192.168.1.50`. Several inverters: separate them with commas. The port is 8899 unless you type another one (`192.168.1.50:8899`). The inverters do not announce themselves on the network: there is no automatic search.
2. **Reading interval**: how often the powers are read (10, 15, 30 or 60 seconds; 30 by default). The energy counters, temperatures and battery health are read every 5 minutes.
3. **Language of the texts**: the language of the feature names, of the states and of the texts given to scenes. Automatic follows the language of the last widget shown.
4. Press **Test the connection**: it reads each inverter and shows its serial number, firmware, state, solar power and battery.

The inverter serves one client at a time well: when the RCT Power app is open on a phone, readings may fail for a while. Close the app when you do not need it.

## Usage

### Devices

Open **Discover**: each inverter becomes a Gladys device, named as in the RCT Power app. Every feature is read-only. The features of the second solar string only exist when it is connected; the battery ones when the inverter has a battery.

| Feature                          | Meaning                                                             |
| -------------------------------- | ------------------------------------------------------------------- |
| State                            | Feed-in, Standby, Battery passive (off grid), Insulation check…     |
| Faults                           | "None", or the active faults with the text of the manufacturer      |
| Solar power                      | W, both strings together                                            |
| Solar power string A / B         | W, with two strings connected                                       |
| House consumption                | W                                                                   |
| Grid power                       | W, positive when drawing from the grid, negative when feeding in    |
| Battery level                    | %                                                                   |
| Battery charge / discharge power | W                                                                   |
| Battery status                   | Normal, Charging, Discharging, Balancing, Calibrating               |
| Solar production today           | kWh                                                                 |
| House consumption today          | kWh                                                                 |
| Solar production index           | kWh, the counter of the inverter since its installation             |
| Grid import index / export index | kWh, counters of the inverter: they feed the energy views of Gladys |
| Battery charge / discharge index | kWh                                                                 |
| Heat sink / battery temperature  | °C                                                                  |

The house consumption is published as the consumption of the day, not as an index: if a Linky or another meter already counts your house in Gladys, it is not counted twice.

### Dashboard widgets

![Generated illustration of the two widgets: the live powers with the state and the faults, and the energy of the day with the battery health — not a screenshot](https://raw.githubusercontent.com/William-De71/gladys-rct-power/main/docs/assets/widgets.en.png)

- **Solar live**: solar, house, grid (import or export) and battery powers, the battery level, the state of the inverter, its faults and the off-grid mode.
- **Solar today**: the solar production, house consumption, grid import and export of the day, the self-sufficiency (share of the house covered without the grid) and the self-consumption (share of the solar energy used at home); the battery health, cycles and charge range.

Each widget can be tied to one inverter (setting "Inverter"); empty, it shows the first one.

### Scenes

Triggers:

- **Inverter state changed**: the operating state changes (for example from Standby to Feed-in), with the new and previous states.
- **Fault raised** / **Fault cleared**: a fault of the manufacturer's table appears or goes away, with its number and text.
- **Off grid (power cut)**: the inverter separates from the grid and runs the house on its battery, or comes back to the grid.
- **Connection lost or back**: the inverter does not answer three readings in a row, or answers again.

Action: **Read the values** reads the inverter now and gives its powers, battery level, energy of the day, self-sufficiency, state, faults and a ready-made summary ("Solar 4.3 kW, house 0.8 kW, grid -1.5 kW, battery 76 %.") to the next steps.

The powers, battery level and energies are device features: use them directly in scene conditions ("when the battery level is above 90 %").

Examples:

- When the battery level goes above 95 % and the solar power is above 2,000 W → start the water heater.
- When the inverter goes off grid → send "Power cut: the house runs on the battery" to your phone, and switch off the big consumers.
- When a fault is raised → send `{{triggerEvent.data.fault_text}}` to your phone.

### Transport

Local only: the integration reaches the Wi-Fi board of the inverter on TCP port 8899 of your network, one short session per reading. No data leaves your network. The protocol of the inverter has no password: anyone on your network can read it, with or without Gladys.

## Troubleshooting

- **"No inverter configured"**: type the IP address of the inverter in "Inverter addresses".
- **"no answer (… ECONNREFUSED)"**: the address answers but not on port 8899: check the address, and that the inverter is the one at that address.
- **"no answer (… timeout)"** or **"none answers right now"**: the inverter is unreachable (Wi-Fi, address changed) or busy with the RCT Power app: close the app and test again.
- **A value is missing**: some objects do not exist on every model or firmware; the integration shows what the inverter answers.
- **The grid or the battery has the wrong sign**: report it with the result of "Test the connection" and the values shown by the RCT Power app at the same time.
- To report a problem: the versions of Gladys and of the integration, the model and firmware of the inverter, the result of "Test the connection" and the logs of the integration (Integrations → RCT Power).
