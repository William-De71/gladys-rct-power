// -----------------------------------------------------------------------------
// Texts of the integration, in English, French, German and Spanish (English
// fallback).
//
// The manifest carries its own labels; these are the texts the code writes at
// runtime: feature names, states, widget contents, scene texts, messages of
// the Configuration screen. Vocabulary of the Gladys interface (appareil /
// Gerät / dispositivo) and of solar installations (onduleur / Wechselrichter /
// inversor, injection / Einspeisung / vertido, autonomie / Autarkie /
// autosuficiencia). The fault descriptions stay those of the manufacturer, in
// English (objects.js).
// -----------------------------------------------------------------------------

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  // Inverter states (table 12 of the protocol document).
  state_standby: { en: 'Standby', fr: 'Veille', de: 'Standby', es: 'En espera' },
  state_initialization: {
    en: 'Initialization',
    fr: 'Initialisation',
    de: 'Initialisierung',
    es: 'Inicialización',
  },
  state_efficiency: {
    en: 'Efficiency (test)',
    fr: 'Rendement (test)',
    de: 'Wirkungsgrad (Test)',
    es: 'Rendimiento (prueba)',
  },
  state_insulation_check: {
    en: 'Insulation check',
    fr: 'Contrôle d’isolement',
    de: 'Isolationsprüfung',
    es: 'Control de aislamiento',
  },
  state_island_check: {
    en: 'Island check',
    fr: 'Contrôle d’îlotage',
    de: 'Inselprüfung',
    es: 'Comprobación de isla',
  },
  state_power_check: {
    en: 'Power check',
    fr: 'Contrôle de puissance',
    de: 'Leistungsprüfung',
    es: 'Comprobación de potencia',
  },
  state_symmetry: {
    en: 'DC link alignment',
    fr: 'Équilibrage du bus continu',
    de: 'Zwischenkreis-Abgleich',
    es: 'Equilibrado del bus de continua',
  },
  state_relays_test: {
    en: 'Relays test',
    fr: 'Test des relais',
    de: 'Relaistest',
    es: 'Prueba de relés',
  },
  state_grid_passive: {
    en: 'Grid passive',
    fr: 'Réseau passif',
    de: 'Netz passiv',
    es: 'Red pasiva',
  },
  state_prepare_battery_passive: {
    en: 'Preparing battery passive',
    fr: 'Préparation batterie passive',
    de: 'Vorbereitung Batterie passiv',
    es: 'Preparando batería pasiva',
  },
  state_battery_passive: {
    en: 'Battery passive (off grid)',
    fr: 'Batterie passive (hors réseau)',
    de: 'Batterie passiv (netzgetrennt)',
    es: 'Batería pasiva (sin red)',
  },
  state_hardware_check: {
    en: 'Hardware check',
    fr: 'Contrôle matériel',
    de: 'Hardwareprüfung',
    es: 'Comprobación del hardware',
  },
  state_feed_in: { en: 'Feed-in', fr: 'Injection', de: 'Einspeisung', es: 'Vertido' },
  state_unknown: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },

  // Battery statuses.
  battery_normal: { en: 'Normal', fr: 'Normal', de: 'Normal', es: 'Normal' },
  battery_charging: { en: 'Charging', fr: 'En charge', de: 'Lädt', es: 'Cargando' },
  battery_discharging: {
    en: 'Discharging',
    fr: 'En décharge',
    de: 'Entlädt',
    es: 'Descargando',
  },
  battery_calibrating: {
    en: 'Calibrating',
    fr: 'Calibrage',
    de: 'Kalibrierung',
    es: 'Calibrando',
  },
  battery_balancing: {
    en: 'Balancing',
    fr: 'Équilibrage',
    de: 'Ausgleich',
    es: 'Equilibrando',
  },
  battery_other: { en: 'Other', fr: 'Autre', de: 'Sonstiges', es: 'Otro' },

  // Feature names (the inverter name comes first: "Garage – Solar power").
  feature_status: { en: 'State', fr: 'État', de: 'Zustand', es: 'Estado' },
  feature_faults: { en: 'Faults', fr: 'Défauts', de: 'Störungen', es: 'Fallos' },
  feature_solar_power: {
    en: 'Solar power',
    fr: 'Puissance solaire',
    de: 'Solarleistung',
    es: 'Potencia solar',
  },
  feature_solar_power_a: {
    en: 'Solar power string A',
    fr: 'Puissance solaire chaîne A',
    de: 'Solarleistung String A',
    es: 'Potencia solar cadena A',
  },
  feature_solar_power_b: {
    en: 'Solar power string B',
    fr: 'Puissance solaire chaîne B',
    de: 'Solarleistung String B',
    es: 'Potencia solar cadena B',
  },
  feature_house_power: {
    en: 'House consumption',
    fr: 'Consommation de la maison',
    de: 'Hausverbrauch',
    es: 'Consumo de la casa',
  },
  feature_grid_power: {
    en: 'Grid power',
    fr: 'Puissance réseau',
    de: 'Netzleistung',
    es: 'Potencia de red',
  },
  feature_battery_level: {
    en: 'Battery level',
    fr: 'Niveau de la batterie',
    de: 'Batteriestand',
    es: 'Nivel de la batería',
  },
  feature_battery_charge_power: {
    en: 'Battery charge power',
    fr: 'Puissance de charge batterie',
    de: 'Batterie-Ladeleistung',
    es: 'Potencia de carga de la batería',
  },
  feature_battery_discharge_power: {
    en: 'Battery discharge power',
    fr: 'Puissance de décharge batterie',
    de: 'Batterie-Entladeleistung',
    es: 'Potencia de descarga de la batería',
  },
  feature_battery_status: {
    en: 'Battery status',
    fr: 'État de la batterie',
    de: 'Batteriestatus',
    es: 'Estado de la batería',
  },
  feature_solar_today: {
    en: 'Solar production today',
    fr: 'Production solaire du jour',
    de: 'Solarertrag heute',
    es: 'Producción solar de hoy',
  },
  feature_house_today: {
    en: 'House consumption today',
    fr: 'Consommation de la maison du jour',
    de: 'Hausverbrauch heute',
    es: 'Consumo de la casa hoy',
  },
  feature_solar_index: {
    en: 'Solar production index',
    fr: 'Index de production solaire',
    de: 'Zählerstand Solarertrag',
    es: 'Índice de producción solar',
  },
  feature_grid_import_index: {
    en: 'Grid import index',
    fr: 'Index de soutirage réseau',
    de: 'Zählerstand Netzbezug',
    es: 'Índice de consumo de red',
  },
  feature_grid_export_index: {
    en: 'Grid export index',
    fr: 'Index d’injection réseau',
    de: 'Zählerstand Einspeisung',
    es: 'Índice de vertido a red',
  },
  feature_battery_charge_index: {
    en: 'Battery charge index',
    fr: 'Index de charge batterie',
    de: 'Zählerstand Batterieladung',
    es: 'Índice de carga de la batería',
  },
  feature_battery_discharge_index: {
    en: 'Battery discharge index',
    fr: 'Index de décharge batterie',
    de: 'Zählerstand Batterieentladung',
    es: 'Índice de descarga de la batería',
  },
  feature_heat_sink_temperature: {
    en: 'Heat sink temperature',
    fr: 'Température du dissipateur',
    de: 'Kühlkörpertemperatur',
    es: 'Temperatura del disipador',
  },
  feature_battery_temperature: {
    en: 'Battery temperature',
    fr: 'Température de la batterie',
    de: 'Batterietemperatur',
    es: 'Temperatura de la batería',
  },
  noFault: { en: 'None', fr: 'Aucun', de: 'Keine', es: 'Ninguno' },

  // Widgets.
  tileSolar: { en: 'Solar', fr: 'Solaire', de: 'Solar', es: 'Solar' },
  tileHouse: { en: 'House', fr: 'Maison', de: 'Haus', es: 'Casa' },
  tileGrid: { en: 'Grid', fr: 'Réseau', de: 'Netz', es: 'Red' },
  tileImport: { en: 'Grid import', fr: 'Soutirage', de: 'Netzbezug', es: 'Consumo de red' },
  tileExport: { en: 'Grid export', fr: 'Injection', de: 'Einspeisung', es: 'Vertido' },
  tileBattery: { en: 'Battery', fr: 'Batterie', de: 'Batterie', es: 'Batería' },
  tileCharging: { en: 'Charging', fr: 'Charge', de: 'Laden', es: 'Carga' },
  tileDischarging: { en: 'Discharging', fr: 'Décharge', de: 'Entladen', es: 'Descarga' },
  tileBatteryIdle: {
    en: 'Battery idle',
    fr: 'Batterie au repos',
    de: 'Batterie ruht',
    es: 'Batería en reposo',
  },
  tileSolarToday: { en: 'Solar', fr: 'Solaire', de: 'Solar', es: 'Solar' },
  tileHouseToday: { en: 'House', fr: 'Maison', de: 'Haus', es: 'Casa' },
  tileImportToday: { en: 'Imported', fr: 'Soutiré', de: 'Bezogen', es: 'Consumido' },
  tileExportToday: { en: 'Exported', fr: 'Injecté', de: 'Eingespeist', es: 'Vertido' },
  tileAutarky: {
    en: 'Self-sufficiency',
    fr: 'Autonomie',
    de: 'Autarkie',
    es: 'Autosuficiencia',
  },
  tileSelfConsumption: {
    en: 'Self-consumption',
    fr: 'Autoconso',
    de: 'Eigenverbrauch',
    es: 'Autoconsumo',
  },
  rowConnection: { en: 'Connection', fr: 'Connexion', de: 'Verbindung', es: 'Conexión' },
  rowState: { en: 'Inverter', fr: 'Onduleur', de: 'Wechselrichter', es: 'Inversor' },
  rowGrid: { en: 'Grid', fr: 'Réseau', de: 'Netz', es: 'Red' },
  rowFaults: { en: 'Faults', fr: 'Défauts', de: 'Störungen', es: 'Fallos' },
  rowHealth: {
    en: 'Battery health',
    fr: 'Santé de la batterie',
    de: 'Batteriezustand',
    es: 'Salud de la batería',
  },
  rowCycles: {
    en: 'Battery cycles',
    fr: 'Cycles de la batterie',
    de: 'Batteriezyklen',
    es: 'Ciclos de la batería',
  },
  rowSocRange: {
    en: 'Charge range',
    fr: 'Plage de charge',
    de: 'Ladebereich',
    es: 'Rango de carga',
  },
  offline: { en: 'No answer', fr: 'Pas de réponse', de: 'Keine Antwort', es: 'Sin respuesta' },
  islandOn: {
    en: 'Off grid: on battery',
    fr: 'Hors réseau : sur batterie',
    de: 'Netzgetrennt: Batterie',
    es: 'Sin red: con batería',
  },
  faultsCount: {
    en: '{n} active faults',
    fr: '{n} défauts actifs',
    de: '{n} aktive Störungen',
    es: '{n} fallos activos',
  },
  updated: {
    en: '{inverter} · {when}',
    fr: '{inverter} · {when}',
    de: '{inverter} · {when}',
    es: '{inverter} · {when}',
  },
  noInverter: {
    en: 'No RCT Power inverter yet: type its address in the configuration of the integration.',
    fr: 'Aucun onduleur RCT Power pour l’instant : saisissez son adresse dans la configuration de l’intégration.',
    de: 'Noch kein RCT-Power-Wechselrichter: Gib seine Adresse in der Konfiguration der Integration ein.',
    es: 'Todavía no hay ningún inversor RCT Power: escriba su dirección en la configuración de la integración.',
  },
  offlineBody: {
    en: '{inverter} has not answered yet: is it on the network, and is the RCT Power app closed?',
    fr: '{inverter} n’a pas encore répondu : est-il sur le réseau, et l’application RCT Power est-elle fermée ?',
    de: '{inverter} hat noch nicht geantwortet: Ist er im Netzwerk und die RCT-Power-App geschlossen?',
    es: '{inverter} aún no ha respondido: ¿está en la red y la aplicación RCT Power está cerrada?',
  },
  noEnergyYet: {
    en: 'The energy counters arrive within five minutes.',
    fr: 'Les compteurs d’énergie arrivent d’ici cinq minutes.',
    de: 'Die Energiezähler kommen innerhalb von fünf Minuten.',
    es: 'Los contadores de energía llegan en menos de cinco minutos.',
  },

  // Scene texts.
  sumSolar: {
    en: 'solar {kw} kW',
    fr: 'solaire {kw} kW',
    de: 'Solar {kw} kW',
    es: 'solar {kw} kW',
  },
  sumHouse: { en: 'house {kw} kW', fr: 'maison {kw} kW', de: 'Haus {kw} kW', es: 'casa {kw} kW' },
  sumGrid: { en: 'grid {kw} kW', fr: 'réseau {kw} kW', de: 'Netz {kw} kW', es: 'red {kw} kW' },
  sumBattery: {
    en: 'battery {level} %',
    fr: 'batterie {level} %',
    de: 'Batterie {level} %',
    es: 'batería {level} %',
  },

  // Configuration screen.
  statusNoInverter: {
    en: 'No inverter configured: type the IP address of its Wi-Fi board (port 8899).',
    fr: 'Aucun onduleur configuré : saisissez l’adresse IP de sa carte Wi-Fi (port 8899).',
    de: 'Kein Wechselrichter konfiguriert: Gib die IP-Adresse seiner WLAN-Karte ein (Port 8899).',
    es: 'Ningún inversor configurado: escriba la dirección IP de su tarjeta Wi-Fi (puerto 8899).',
  },
  statusOk: {
    en: '{connected} of {inverters} inverter(s) answering.',
    fr: '{connected} onduleur(s) sur {inverters} répond(ent).',
    de: '{connected} von {inverters} Wechselrichter(n) antworten.',
    es: '{connected} de {inverters} inversor(es) responden.',
  },
  statusNoneConnected: {
    en: '{inverters} inverter(s) configured, none answers right now.',
    fr: '{inverters} onduleur(s) configuré(s), aucun ne répond pour l’instant.',
    de: '{inverters} Wechselrichter konfiguriert, keiner antwortet gerade.',
    es: '{inverters} inversor(es) configurado(s), ninguno responde ahora.',
  },
  testLine: {
    en: '{inverter} ({address}): serial {serial}, firmware {firmware}, {state}, solar {solar} W, battery {battery}.',
    fr: '{inverter} ({address}) : n° de série {serial}, firmware {firmware}, {state}, solaire {solar} W, batterie {battery}.',
    de: '{inverter} ({address}): Seriennummer {serial}, Firmware {firmware}, {state}, Solar {solar} W, Batterie {battery}.',
    es: '{inverter} ({address}): n.º de serie {serial}, firmware {firmware}, {state}, solar {solar} W, batería {battery}.',
  },
  testNoBattery: { en: 'none', fr: 'aucune', de: 'keine', es: 'ninguna' },
  testUnreachable: {
    en: '{address}: no answer ({error}).',
    fr: '{address} : pas de réponse ({error}).',
    de: '{address}: keine Antwort ({error}).',
    es: '{address}: sin respuesta ({error}).',
  },

  never: { en: 'never', fr: 'jamais', de: 'nie', es: 'nunca' },
  justNow: { en: 'just now', fr: "à l'instant", de: 'gerade eben', es: 'ahora mismo' },
  minutesAgo: { en: '{n} min ago', fr: 'il y a {n} min', de: 'vor {n} Min.', es: 'hace {n} min' },
  hoursAgo: { en: '{n} h ago', fr: 'il y a {n} h', de: 'vor {n} Std.', es: 'hace {n} h' },
  daysAgo: { en: '{n} d ago', fr: 'il y a {n} j', de: 'vor {n} T.', es: 'hace {n} d' },
};

/**
 * @description Whether a value is one of the languages of the integration.
 * @param {unknown} language - The value.
 * @returns {boolean} A language.
 */
const isLanguage = (language) => LANGUAGES.includes(language);

/**
 * @description A text in a language (English fallback), with its
 * substitutions.
 * @param {string} key - The TEXTS key.
 * @param {string} language - The language.
 * @param {object} [values] - The substitutions.
 * @returns {string} The text.
 * @example
 * t('minutesAgo', 'fr', { n: 3 }); // -> 'il y a 3 min'
 */
function t(key, language, values = {}) {
  const entry = TEXTS[key];
  if (!entry) return key;
  const template = entry[language] ?? entry.en;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

/**
 * @description The text in every language, for a multi-language message.
 * @param {string|Function} key - The TEXTS key, or `(language) => string`.
 * @param {object} [values] - The substitutions.
 * @returns {{ en: string, fr: string, de: string, es: string }} The message.
 */
function all(key, values = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      typeof key === 'function' ? key(language) : t(key, language, values),
    ]),
  );
}

const locale = (language) => (isLanguage(language) ? language : 'en');

/**
 * @description A number written in a language ("20,5", "20.5").
 * @param {number} n - The number.
 * @param {string} language - The language.
 * @param {number} [digits] - The fraction digits at most.
 * @returns {string} The text.
 */
const formatNumber = (n, language, digits = 1) =>
  new Intl.NumberFormat(locale(language), { maximumFractionDigits: digits }).format(n);

/**
 * @description How long ago an instant was: "just now", "12 min ago".
 * @param {number|null} at - The instant, in ms (null: never).
 * @param {number} now - Now, in ms.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
function ago(at, now, language) {
  if (!at) return t('never', language);
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return t('justNow', language);
  if (minutes < 60) return t('minutesAgo', language, { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('hoursAgo', language, { n: hours });
  return t('daysAgo', language, { n: Math.floor(hours / 24) });
}

export { LANGUAGES, TEXTS, isLanguage, t, all, formatNumber, ago };
