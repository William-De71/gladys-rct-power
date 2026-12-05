# RCT Power

## Überblick

Diese Integration bringt deinen **RCT-Power-Wechselrichter** (Power Storage DC, Power Storage AC, Power Inverter) in Gladys. Sie liest den Solarertrag, den Hausverbrauch, Netzbezug und Einspeisung, die Batterie (Stand, Laden und Entladen), die Energiezähler, den Zustand des Wechselrichters und seine Störungen.

Typische Anwendungen: die Anlage auf dem Dashboard verfolgen, Netz- und Solarenergie in den Energieansichten von Gladys zählen, die Waschmaschine starten, wenn die Batterie voll ist und die Sonne scheint, bei einer Störung oder einem Stromausfall gewarnt werden (der Wechselrichter geht netzgetrennt auf seine Batterie).

Alles bleibt in deinem Netzwerk: Gladys spricht direkt mit der WLAN-Karte des Wechselrichters, über das von RCT Power veröffentlichte Protokoll (das der RCT-Power-App, TCP-Port 8899). Kein Konto, keine Cloud. Die Integration **liest nur**: sie ändert nie eine Einstellung des Wechselrichters.

## Voraussetzungen

- Gladys Assistant 5.3.0 oder neuer.
- Ein RCT-Power-Wechselrichter im selben Netzwerk wie Gladys (WLAN mit der RCT-Power-App eingerichtet).
- Seine IP-Adresse: gib ihm im Router eine feste Adresse (DHCP-Reservierung), damit sie sich nicht ändert.

## Konfiguration

1. **Adressen der Wechselrichter**: die IP-Adresse des Wechselrichters, zum Beispiel `192.168.1.50`. Mehrere Wechselrichter: durch Kommas trennen. Der Port ist 8899, außer du gibst einen anderen ein (`192.168.1.50:8899`). Die Wechselrichter melden sich nicht im Netzwerk: es gibt keine automatische Suche.
2. **Leseintervall**: wie oft die Leistungen gelesen werden (10, 15, 30 oder 60 Sekunden; standardmäßig 30). Energiezähler, Temperaturen und Batteriezustand werden alle 5 Minuten gelesen.
3. **Sprache der Texte**: die Sprache der Funktionsnamen, der Zustände und der an Szenen übergebenen Texte. Automatisch folgt der Sprache des zuletzt angezeigten Widgets.
4. Drücke **Verbindung testen**: sie liest jeden Wechselrichter und zeigt Seriennummer, Firmware, Zustand, Solarleistung und Batterie.

Der Wechselrichter bedient gut nur einen Client gleichzeitig: ist die RCT-Power-App auf einem Handy offen, können Lesungen eine Zeit lang fehlschlagen. Schließe die App, wenn du sie nicht brauchst.

## Verwendung

### Geräte

Öffne **Entdecken**: jeder Wechselrichter wird ein Gladys-Gerät, benannt wie in der RCT-Power-App. Alle Funktionen sind schreibgeschützt. Die Funktionen des zweiten Strings gibt es nur, wenn er angeschlossen ist; die der Batterie nur, wenn der Wechselrichter eine hat.

| Funktion                                | Bedeutung                                                                    |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| Zustand                                 | Einspeisung, Standby, Batterie passiv (netzgetrennt), Isolationsprüfung…     |
| Störungen                               | „Keine“ oder die aktiven Störungen mit dem Text des Herstellers (Englisch)   |
| Solarleistung                           | W, beide Strings zusammen                                                    |
| Solarleistung String A / B              | W, mit zwei angeschlossenen Strings                                          |
| Hausverbrauch                           | W                                                                            |
| Netzleistung                            | W, positiv bei Netzbezug, negativ bei Einspeisung                            |
| Batteriestand                           | %                                                                            |
| Batterie-Lade- / Entladeleistung        | W                                                                            |
| Batteriestatus                          | Normal, Lädt, Entlädt, Ausgleich, Kalibrierung                               |
| Solarertrag heute                       | kWh                                                                          |
| Hausverbrauch heute                     | kWh                                                                          |
| Zählerstand Solarertrag                 | kWh, der Zähler des Wechselrichters seit der Installation                    |
| Zählerstand Netzbezug / Einspeisung     | kWh, Zähler des Wechselrichters: sie speisen die Energieansichten von Gladys |
| Zählerstand Batterieladung / -entladung | kWh                                                                          |
| Kühlkörper- / Batterietemperatur        | °C                                                                           |

Der Hausverbrauch wird als Tagesverbrauch veröffentlicht, nicht als Zählerstand: zählt schon ein anderer Zähler dein Haus in Gladys, wird nichts doppelt gezählt.

### Dashboard-Widgets

![Generierte Illustration der zwei Widgets: die Leistungen live mit Zustand und Störungen, und die Energie des Tages mit dem Batteriezustand — kein Screenshot](https://raw.githubusercontent.com/William-De71/gladys-rct-power/main/docs/assets/widgets.de.png)

- **Solar live**: Solar-, Haus-, Netz- (Bezug oder Einspeisung) und Batterieleistung, Batteriestand, Zustand des Wechselrichters, Störungen und Inselbetrieb.
- **Solar heute**: Solarertrag, Hausverbrauch, Netzbezug und Einspeisung des Tages, Autarkie (Anteil des Hauses ohne Netz gedeckt) und Eigenverbrauch (Anteil der Solarenergie im Haus genutzt); Batteriezustand, Zyklen und Ladebereich.

Jedes Widget kann an einen Wechselrichter gebunden werden (Einstellung „Wechselrichter“); leer zeigt es den ersten.

### Szenen

Auslöser:

- **Zustand des Wechselrichters geändert**: der Betriebszustand ändert sich (zum Beispiel von Standby zu Einspeisung), mit neuem und vorherigem Zustand.
- **Störung aufgetreten** / **Störung behoben**: eine Störung aus der Herstellertabelle erscheint oder verschwindet, mit Nummer und Text.
- **Netzgetrennt (Stromausfall)**: der Wechselrichter trennt sich vom Netz und versorgt das Haus aus der Batterie, oder kehrt ans Netz zurück.
- **Verbindung verloren oder zurück**: der Wechselrichter antwortet drei Lesungen in Folge nicht, oder wieder.

Aktion: **Werte lesen** liest den Wechselrichter sofort und gibt Leistungen, Batteriestand, Tagesenergie, Autarkie, Zustand, Störungen und eine fertige Zusammenfassung („Solar 4,3 kW, Haus 0,8 kW, Netz -1,5 kW, Batterie 76 %.“) an die nächsten Schritte weiter.

Leistungen, Batteriestand und Energien sind Gerätefunktionen: nutze sie direkt in Szenenbedingungen („wenn der Batteriestand über 90 % liegt“).

Beispiele:

- Wenn der Batteriestand über 95 % und die Solarleistung über 2.000 W liegt → den Warmwasserspeicher einschalten.
- Wenn der Wechselrichter netzgetrennt geht → „Stromausfall: das Haus läuft auf Batterie“ ans Handy senden und große Verbraucher abschalten.
- Wenn eine Störung auftritt → `{{triggerEvent.data.fault_text}}` ans Handy senden.

### Übertragung

Nur lokal: die Integration erreicht die WLAN-Karte des Wechselrichters über TCP-Port 8899 in deinem Netzwerk, eine kurze Sitzung pro Lesung. Keine Daten verlassen dein Netzwerk. Das Protokoll des Wechselrichters hat kein Passwort: jeder in deinem Netzwerk kann ihn lesen, mit oder ohne Gladys.

## Fehlerbehebung

- **„Kein Wechselrichter konfiguriert“**: gib die IP-Adresse des Wechselrichters unter „Adressen der Wechselrichter“ ein.
- **„keine Antwort (… ECONNREFUSED)“**: die Adresse antwortet, aber nicht auf Port 8899: prüfe die Adresse und ob dort wirklich der Wechselrichter ist.
- **„keine Antwort (… timeout)“** oder **„keiner antwortet gerade“**: der Wechselrichter ist nicht erreichbar (WLAN, Adresse geändert) oder mit der RCT-Power-App beschäftigt: schließe die App und teste erneut.
- **Ein Wert fehlt**: manche Objekte gibt es nicht bei jedem Modell oder jeder Firmware; die Integration zeigt, was der Wechselrichter antwortet.
- **Netz oder Batterie haben das falsche Vorzeichen**: melde es mit dem Ergebnis von „Verbindung testen“ und den gleichzeitig in der RCT-Power-App angezeigten Werten.
- Um ein Problem zu melden: die Versionen von Gladys und der Integration, Modell und Firmware des Wechselrichters, das Ergebnis von „Verbindung testen“ und die Logs der Integration (Integrationen → RCT Power).
