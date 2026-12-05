# Gladys RCT Power

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-rct-power?sort=semver)](https://github.com/William-De71/gladys-rct-power/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-rct-power/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-rct-power/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![RCT Power pour Gladys Assistant](cover.jpg)

Intégration externe [Gladys Assistant](https://gladysassistant.com) pour les **onduleurs RCT Power** (Power Storage DC / AC, Power Inverter) : production solaire, consommation de la maison, soutirage et injection réseau, batterie, compteurs d’énergie, état et défauts, lus sur votre réseau local. Les scènes réagissent aux défauts, aux coupures de courant et aux changements d’état ; deux widgets montrent les puissances en direct et l’énergie du jour.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sans lien avec RCT Power GmbH. Écrite d’après le document de protocole publié par RCT Power (« RCT Power Serial Communication Protocol », version 1.14), et testée contre un onduleur fictif qui parle ce protocole ; pas encore contre un vrai onduleur.

## Fonctionnalités

- **En local, sans compte** : le protocole de la carte Wi-Fi de l’onduleur (port TCP 8899), celui de l’application RCT Power. Saisissez l’adresse IP de l’onduleur ; plusieurs onduleurs sont possibles.
- **Lecture seule** : l’intégration n’écrit jamais dans l’onduleur.
- **Un appareil Gladys par onduleur** : état, défauts, puissance solaire (et par chaîne), consommation de la maison, puissance réseau, niveau, charge et décharge de la batterie, énergie du jour, index solaire, réseau et batterie, températures. Les chaînes et la batterie suivent l’installation.
- **Vues énergie** : les index de soutirage et d’injection et l’index de production alimentent l’énergie de Gladys ; la maison n’est comptée qu’au jour, jamais deux fois avec un Linky.
- **5 déclencheurs de scène**, **1 action de scène** et **2 widgets** (ci-dessous), un bouton **Tester la connexion**.
- Quatre langues partout : anglais, français, allemand, espagnol.

## Fonctionnement

![Architecture : le conteneur de l’intégration lit la carte Wi-Fi de l’onduleur sur le port TCP 8899 et publie appareils, états, événements et widgets vers Gladys (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[conteneur gladys-rct-power]
  I -- "appareils, états modifiés, événements de scène, widgets" --> G
  I -- "TCP 8899 : trames READ, une courte session par lecture" --> R[carte Wi-Fi de l’onduleur RCT Power]
  R -- "trames RESPONSE : puissances, compteurs, état, défauts" --> I
  S[(/data/state.json)] -- "onduleurs trouvés" --> I
```

De l’adresse saisie à une scène :

```mermaid
sequenceDiagram
  participant U as Utilisateur
  participant G as Gladys
  participant I as Intégration
  participant R as Onduleur
  U->>G: Adresses des onduleurs : 192.168.1.50
  G->>I: configuration
  I->>R: READ inverter_sn, android_description, battery.bms_sn…
  R-->>I: RESPONSE (n° de série, nom, batterie)
  I->>G: appareil découvert
  U->>G: Découvrir, ajouter l’onduleur
  loop toutes les 30 s (énergie toutes les 5 min)
    I->>R: READ puissances, état, défauts, battery.soc…
    R-->>I: trames RESPONSE
    I->>G: états modifiés
  end
  R-->>I: prim_sm.island_flag = 1 (coupure)
  I->>G: événement island_mode_changed (started)
```

### Transport

Local uniquement : la carte Wi-Fi de l’onduleur sur le port TCP 8899 de votre réseau. Aucune donnée ne quitte votre réseau.

## Appareils et fonctionnalités

| Fonctionnalité                     | Catégorie / type                              | Unité |
| ---------------------------------- | --------------------------------------------- | ----- |
| État, Défauts                      | `text` / `text`                               | —     |
| Puissance solaire (chaîne A, B)    | `energy-production-sensor` / power            | W     |
| Consommation de la maison          | `energy-sensor` / power                       | W     |
| Puissance réseau                   | `grid-sensor` / power (signée)                | W     |
| Niveau de la batterie              | `battery-storage` / battery-level             | %     |
| Charge, décharge batterie          | `battery-storage` / charge-, discharge-power  | W     |
| État de la batterie                | `text` / `text`                               | —     |
| Production solaire du jour         | `energy-production-sensor` / daily-production | kWh   |
| Consommation de la maison du jour  | `energy-sensor` / index-today                 | kWh   |
| Index de production solaire        | `energy-production-sensor` / index            | kWh   |
| Index de soutirage, d’injection    | `grid-sensor` / input-, output-index          | kWh   |
| Index de charge, décharge batterie | `battery-storage` / charge-, discharge-index  | kWh   |
| Température dissipateur, batterie  | `device-temperature-sensor` / decimal         | °C    |

Toutes les fonctionnalités sont en lecture seule. La puissance réseau est positive en soutirage et négative en injection. La deuxième chaîne et la batterie n’existent que si l’onduleur les a.

## Déclencheurs, actions de scène et widgets

![Illustration générée des deux widgets : les puissances en direct avec l’état et les défauts, et l’énergie du jour avec la santé de la batterie — pas une capture d’écran](docs/assets/widgets.fr.png)

| Type        | Clé                      | Usage                                                           |
| ----------- | ------------------------ | --------------------------------------------------------------- |
| Déclencheur | `inverter_state_changed` | Nouvel état et précédent (filtre sur le nouveau)                |
| Déclencheur | `fault_raised`           | Un défaut de la table du fabricant apparaît (numéro, texte)     |
| Déclencheur | `fault_cleared`          | Il disparaît                                                    |
| Déclencheur | `island_mode_changed`    | Hors réseau sur batterie (coupure), ou retour                   |
| Déclencheur | `connection_changed`     | Pas de réponse à trois lectures de suite (perdue), ou retour    |
| Action      | `read_values`            | Puissances, batterie, énergie du jour, état, défauts, un résumé |
| Widget      | `live`                   | Puissances en direct, batterie, état, défauts, mode hors réseau |
| Widget      | `today`                  | Énergie du jour, autonomie, santé de la batterie                |

Exemples : quand la batterie dépasse 95 % et la puissance solaire 2 000 W → allumer le chauffe-eau ; quand l’onduleur passe hors réseau → envoyer « Coupure de courant » sur votre téléphone ; quand un défaut apparaît → envoyer `{{triggerEvent.data.fault_text}}`.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (les instances plus anciennes ne peuvent pas l’installer).
- Un onduleur RCT Power sur le même réseau que Gladys, avec une adresse IP fixe.

## Installation

- **Depuis le store** : Intégrations → RCT Power → Installer.
- **Depuis l’URL du dépôt** : Intégrations → intégration externe → `https://github.com/William-De71/gladys-rct-power`.
- **Mode développeur** : lancez `npm start` avec les variables fournies par Gladys (voir Développement).

## Configuration

| Champ ou bouton        | Défaut      | Signification                                                       |
| ---------------------- | ----------- | ------------------------------------------------------------------- |
| Adresses des onduleurs | —           | `192.168.1.50`, plusieurs séparées par des virgules, port 8899      |
| Intervalle de lecture  | 30 s        | 10, 15, 30 ou 60 s pour les puissances ; compteurs toutes les 5 min |
| Langue des textes      | automatique | Noms des fonctionnalités, états et textes transmis aux scènes       |
| Tester la connexion    | —           | Lit chaque onduleur et affiche ce qu’il répond                      |

## Utilisation

1. Saisissez l’adresse de l’onduleur, puis appuyez sur **Tester la connexion** (Intégrations → RCT Power → Configuration).
2. **Découvrir**, puis ajoutez l’onduleur.
3. Ajoutez les widgets **Solaire en direct** et **Solaire du jour** à un tableau de bord.
4. Écrivez vos scènes : un défaut ou une coupure sur votre téléphone, le chauffe-eau sur le surplus solaire.

## Développement

```bash
npm install
npm test                       # node --test, uniquement 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg depuis docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<langue>.png
node scripts/fake-inverter.mjs # un onduleur fictif sur 127.0.0.1:8899
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` (fournies par Gladys en mode développeur), et l’intégration lit `TZ` (première estimation de la langue). `DEBUG=gladys-integration-sdk` affiche les journaux du SDK. Sans onduleur, `node scripts/fake-inverter.mjs` répond comme un onduleur sur le port 8899 : saisissez `127.0.0.1` dans « Adresses des onduleurs ».

Les tests couvrent les trames contre les exemples du document de protocole (CRC, échappement, trames longues et d’installation, trames cassées, chaque type), le client TCP contre l’onduleur fictif sur 127.0.0.1 (trames étrangères, objets muets, onduleur qui ne répond plus, une session à la fois, adresses), les appareils (champs exigés par la découverte, couples catégorie / type, signes et unités, chaînes et batterie), les widgets (`validateWidgetContent`), le manifeste, les quatre langues, le script de release, et toute l’intégration contre le faux Gladys du SDK (états, rythme de lecture, déclencheurs, onduleur perdu, action, bouton, redémarrage). `test/structure.test.js` fige toutes les clés que stockent les utilisateurs.

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version depuis les [Conventional Commits](https://www.conventionalcommits.org/) du dernier tag : `feat` → mineure, `fix` / `perf` → corrective, `!` ou `BREAKING CHANGE` → majeure (une mineure avant 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : rédigez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). Ne modifiez jamais `CHANGELOG.md` à la main.
- La 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` affiche la version et les notes sans publier.
- **Branche protégée** : des rulesets imposent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` uniquement) : un run lancé depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour finir une release.
- Après la première release, rendez public le package `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez les problèmes avec les versions de Gladys et de l’intégration, le modèle et le firmware de l’onduleur, le résultat de « Tester la connexion » et les journaux de l’intégration.

## Contribuer

Les issues et pull requests sont bienvenues. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et gardez inchangés tous les identifiants externes et clés stockées (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les vulnérabilités en privé. Le protocole de l’onduleur n’a pas de mot de passe : toute personne sur votre réseau peut le lire, avec ou sans Gladys. Gardez l’onduleur sur votre réseau local et n’ouvrez jamais le port 8899 sur Internet. L’intégration n’écrit jamais dans l’onduleur.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures d’écran. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png` (l’adresse et « Tester la connexion »), `discovery.png` (l’onduleur trouvé), `device.png` (ses fonctionnalités à midi), `scene.png` (une coupure envoyée sur le téléphone).

## Licence

[Apache License 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). Le protocole vient du document publié par RCT Power GmbH ; aucun code n’a été copié. RCT Power est une marque de RCT Power GmbH, citée ici uniquement pour dire avec quels onduleurs l’intégration fonctionne. Merci à la documentation et au SDK de Gladys.
