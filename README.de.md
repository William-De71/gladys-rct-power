# Gladys RCT Power

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-rct-power?sort=semver)](https://github.com/William-De71/gladys-rct-power/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-rct-power/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-rct-power/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![RCT Power für Gladys Assistant](cover.jpg)

Externe [Gladys-Assistant](https://gladysassistant.com)-Integration für **RCT-Power-Wechselrichter** (Power Storage DC / AC, Power Inverter): Solarertrag, Hausverbrauch, Netzbezug und Einspeisung, Batterie, Energiezähler, Zustand und Störungen, im lokalen Netzwerk gelesen. Szenen reagieren auf Störungen, Stromausfälle und Zustandswechsel; zwei Widgets zeigen die Leistungen live und die Energie des Tages.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Nicht mit RCT Power GmbH verbunden. Geschrieben nach dem von RCT Power veröffentlichten Protokolldokument („RCT Power Serial Communication Protocol“, Version 1.14) und gegen einen erfundenen Wechselrichter getestet, der dieses Protokoll spricht; noch nicht gegen einen echten Wechselrichter.

## Funktionen

- **Lokal, ohne Konto**: das Protokoll der WLAN-Karte des Wechselrichters (TCP-Port 8899), das der RCT-Power-App. Gib die IP-Adresse des Wechselrichters ein; mehrere Wechselrichter sind möglich.
- **Nur lesen**: die Integration schreibt nie in den Wechselrichter.
- **Ein Gladys-Gerät pro Wechselrichter**: Zustand, Störungen, Solarleistung (auch pro String), Hausverbrauch, Netzleistung, Batteriestand, Laden und Entladen, Tagesenergie, Zählerstände Solar, Netz und Batterie, Temperaturen. Strings und Batterie folgen der Anlage.
- **Energieansichten**: die Zählerstände Netzbezug und Einspeisung und der Ertragszähler speisen die Energie von Gladys; das Haus wird nur pro Tag gezählt, nie doppelt mit einem anderen Zähler.
- **5 Szenenauslöser**, **1 Szenenaktion** und **2 Dashboard-Widgets** (unten), eine Schaltfläche **Verbindung testen**.
- Vier Sprachen überall: Englisch, Französisch, Deutsch, Spanisch.

## Funktionsweise

![Architektur: der Container der Integration liest die WLAN-Karte des Wechselrichters über TCP-Port 8899 und veröffentlicht Geräte, Zustände, Ereignisse und Widgets an Gladys (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[Container gladys-rct-power]
  I -- "Geräte, geänderte Zustände, Szenenereignisse, Widgets" --> G
  I -- "TCP 8899: READ-Frames, eine kurze Sitzung pro Lesung" --> R[WLAN-Karte des RCT-Power-Wechselrichters]
  R -- "RESPONSE-Frames: Leistungen, Zähler, Zustand, Störungen" --> I
  S[(/data/state.json)] -- "gefundene Wechselrichter" --> I
```

Von der eingegebenen Adresse zu einer Szene:

```mermaid
sequenceDiagram
  participant U as Benutzer
  participant G as Gladys
  participant I as Integration
  participant R as Wechselrichter
  U->>G: Adressen der Wechselrichter: 192.168.1.50
  G->>I: Konfiguration
  I->>R: READ inverter_sn, android_description, battery.bms_sn…
  R-->>I: RESPONSE (Seriennummer, Name, Batterie)
  I->>G: entdecktes Gerät
  U->>G: Entdecken, Wechselrichter hinzufügen
  loop alle 30 s (Energie alle 5 min)
    I->>R: READ Leistungen, Zustand, Störungen, battery.soc…
    R-->>I: RESPONSE-Frames
    I->>G: geänderte Zustände
  end
  R-->>I: prim_sm.island_flag = 1 (Stromausfall)
  I->>G: Ereignis island_mode_changed (started)
```

### Übertragung

Nur lokal: die WLAN-Karte des Wechselrichters über TCP-Port 8899 in deinem Netzwerk. Keine Daten verlassen dein Netzwerk.

## Geräte und Funktionen

| Funktion                               | Kategorie / Typ                               | Einheit |
| -------------------------------------- | --------------------------------------------- | ------- |
| Zustand, Störungen                     | `text` / `text`                               | —       |
| Solarleistung (String A, B)            | `energy-production-sensor` / power            | W       |
| Hausverbrauch                          | `energy-sensor` / power                       | W       |
| Netzleistung                           | `grid-sensor` / power (mit Vorzeichen)        | W       |
| Batteriestand                          | `battery-storage` / battery-level             | %       |
| Batterie Laden, Entladen               | `battery-storage` / charge-, discharge-power  | W       |
| Batteriestatus                         | `text` / `text`                               | —       |
| Solarertrag heute                      | `energy-production-sensor` / daily-production | kWh     |
| Hausverbrauch heute                    | `energy-sensor` / index-today                 | kWh     |
| Zählerstand Solarertrag                | `energy-production-sensor` / index            | kWh     |
| Zählerstand Netzbezug, Einspeisung     | `grid-sensor` / input-, output-index          | kWh     |
| Zählerstand Batterieladung, -entladung | `battery-storage` / charge-, discharge-index  | kWh     |
| Kühlkörper-, Batterietemperatur        | `device-temperature-sensor` / decimal         | °C      |

Alle Funktionen sind schreibgeschützt. Die Netzleistung ist positiv bei Netzbezug und negativ bei Einspeisung. Der zweite String und die Batterie existieren nur, wenn der Wechselrichter sie hat.

## Szenenauslöser, Aktionen und Widgets

![Generierte Illustration der zwei Widgets: die Leistungen live mit Zustand und Störungen, und die Energie des Tages mit dem Batteriezustand — kein Screenshot](docs/assets/widgets.de.png)

| Art      | Schlüssel                | Verwendung                                                              |
| -------- | ------------------------ | ----------------------------------------------------------------------- |
| Auslöser | `inverter_state_changed` | Neuer und vorheriger Zustand (Filter auf den neuen)                     |
| Auslöser | `fault_raised`           | Eine Störung aus der Herstellertabelle erscheint (Nummer, Text)         |
| Auslöser | `fault_cleared`          | Sie verschwindet                                                        |
| Auslöser | `island_mode_changed`    | Netzgetrennt auf Batterie (Stromausfall), oder zurück                   |
| Auslöser | `connection_changed`     | Drei Lesungen in Folge ohne Antwort (verloren), oder zurück             |
| Aktion   | `read_values`            | Leistungen, Batterie, Tagesenergie, Zustand, Störungen, Zusammenfassung |
| Widget   | `live`                   | Leistungen live, Batterie, Zustand, Störungen, Inselbetrieb             |
| Widget   | `today`                  | Tagesenergie, Autarkie, Batteriezustand                                 |

Beispiele: wenn die Batterie über 95 % und die Solarleistung über 2.000 W liegt → Warmwasserspeicher einschalten; wenn der Wechselrichter netzgetrennt geht → „Stromausfall“ ans Handy senden; wenn eine Störung auftritt → `{{triggerEvent.data.fault_text}}` senden.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer (ältere Instanzen können sie nicht installieren).
- Ein RCT-Power-Wechselrichter im selben Netzwerk wie Gladys, mit fester IP-Adresse.

## Installation

- **Aus dem Store**: Integrationen → RCT Power → Installieren.
- **Über die URL des Repositorys**: Integrationen → externe Integration → `https://github.com/William-De71/gladys-rct-power`.
- **Entwicklermodus**: `npm start` mit den von Gladys gelieferten Variablen starten (siehe Entwicklung).

## Konfiguration

| Feld oder Schaltfläche      | Standard    | Bedeutung                                                      |
| --------------------------- | ----------- | -------------------------------------------------------------- |
| Adressen der Wechselrichter | —           | `192.168.1.50`, mehrere durch Kommas getrennt, Port 8899       |
| Leseintervall               | 30 s        | 10, 15, 30 oder 60 s für die Leistungen; Zähler alle 5 Minuten |
| Sprache der Texte           | automatisch | Funktionsnamen, Zustände und an Szenen übergebene Texte        |
| Verbindung testen           | —           | Liest jeden Wechselrichter und zeigt, was er antwortet         |

## Verwendung

1. Gib die Adresse des Wechselrichters ein und drücke **Verbindung testen** (Integrationen → RCT Power → Konfiguration).
2. **Entdecken**, dann den Wechselrichter hinzufügen.
3. Füge die Widgets **Solar live** und **Solar heute** einem Dashboard hinzu.
4. Schreibe deine Szenen: eine Störung oder ein Stromausfall aufs Handy, der Warmwasserspeicher mit Solarüberschuss.

## Entwicklung

```bash
npm install
npm test                       # node --test, nur 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg aus docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<Sprache>.png
node scripts/fake-inverter.mjs # ein erfundener Wechselrichter auf 127.0.0.1:8899
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR` (von Gladys im Entwicklermodus geliefert), und die Integration liest `TZ` (erste Schätzung der Sprache). `DEBUG=gladys-integration-sdk` zeigt die SDK-Logs. Ohne Wechselrichter antwortet `node scripts/fake-inverter.mjs` wie einer auf Port 8899: gib `127.0.0.1` unter „Adressen der Wechselrichter“ ein.

Die Tests decken die Frames gegen die Beispiele des Protokolldokuments ab (CRC, Escaping, lange und Anlagen-Frames, kaputte Frames, jeder Typ), den TCP-Client gegen den erfundenen Wechselrichter auf 127.0.0.1 (fremde Frames, stumme Objekte, ein Wechselrichter, der nicht mehr antwortet, eine Sitzung gleichzeitig, Adressen), die Geräte (von der Entdeckung verlangte Felder, Kategorie-/Typ-Paare, Vorzeichen und Einheiten, Strings und Batterie), die Widgets (`validateWidgetContent`), das Manifest, die vier Sprachen, das Release-Skript und die ganze Integration gegen das falsche Gladys des SDK (Zustände, Leserhythmus, Auslöser, verlorener Wechselrichter, Aktion, Schaltfläche, Neustart). `test/structure.test.js` friert jeden Schlüssel ein, den Benutzer speichern.

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jeder Merge auf `main` startet die CI und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (ein Minor vor 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird erzeugt, der Tag gepusht, das Multi-Architektur-Image gebaut, dann erhält `main` den Release-Commit, das GitHub Release wird erstellt und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: schreibe ihn auf Englisch, für den Benutzer (`pr-title.yml` prüft ihn). Bearbeite `CHANGELOG.md` nie von Hand.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt Version und Notizen ohne Veröffentlichung.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die `v*`-Tags; nur der Maintainer und Deploy Keys kommen durch. Das Release pusht mit dem Deploy Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): ein Lauf aus einem anderen Branch bekommt ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: das Release ruft sie auf, oder starte sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Nach dem ersten Release das `ghcr.io`-Paket öffentlich machen (Package settings → Change visibility), sonst kann Gladys es nicht laden.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melde Probleme mit den Versionen von Gladys und der Integration, Modell und Firmware des Wechselrichters, dem Ergebnis von „Verbindung testen“ und den Logs der Integration.

## Mitwirken

Issues und Pull Requests sind willkommen. Führe `npm run format:check && npm run lint && npm test` aus, bevor du einen Pull Request öffnest, und lass alle externen IDs und gespeicherten Schlüssel unverändert (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): melde Schwachstellen vertraulich. Das Protokoll des Wechselrichters hat kein Passwort: jeder in deinem Netzwerk kann ihn lesen, mit oder ohne Gladys. Halte den Wechselrichter in deinem lokalen Netzwerk und öffne Port 8899 nie ins Internet. Die Integration schreibt nie in den Wechselrichter.

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (die Adresse und „Verbindung testen“), `discovery.png` (der gefundene Wechselrichter), `device.png` (seine Funktionen am Mittag), `scene.png` (ein Stromausfall aufs Handy).

## Lizenz

[Apache License 2.0](LICENSE) — siehe auch [NOTICE](NOTICE). Das Protokoll stammt aus dem von RCT Power GmbH veröffentlichten Dokument; es wurde kein Code kopiert. RCT Power ist eine Marke der RCT Power GmbH, hier nur genannt, um zu sagen, mit welchen Wechselrichtern die Integration funktioniert. Danke an die Dokumentation und das SDK von Gladys.
