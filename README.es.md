# Gladys RCT Power

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-rct-power?sort=semver)](https://github.com/William-De71/gladys-rct-power/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-rct-power/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-rct-power/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![RCT Power para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) para los **inversores RCT Power** (Power Storage DC / AC, Power Inverter): producción solar, consumo de la casa, consumo y vertido a la red, batería, contadores de energía, estado y fallos, leídos en su red local. Las escenas reaccionan a los fallos, los cortes de luz y los cambios de estado; dos widgets muestran las potencias en directo y la energía del día.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sin relación con RCT Power GmbH. Escrita a partir del documento de protocolo publicado por RCT Power («RCT Power Serial Communication Protocol», versión 1.14) y probada contra un inversor ficticio que habla ese protocolo; todavía no contra un inversor real.

## Funciones

- **Local, sin cuenta**: el protocolo de la tarjeta Wi-Fi del inversor (puerto TCP 8899), el de la aplicación RCT Power. Escriba la dirección IP del inversor; se admiten varios inversores.
- **Solo lectura**: la integración nunca escribe en el inversor.
- **Un dispositivo de Gladys por inversor**: estado, fallos, potencia solar (y por cadena), consumo de la casa, potencia de red, nivel, carga y descarga de la batería, energía del día, índices solar, de red y de batería, temperaturas. Las cadenas y la batería siguen la instalación.
- **Vistas de energía**: los índices de consumo y vertido de red y el índice de producción alimentan la energía de Gladys; la casa solo se cuenta por día, nunca dos veces con otro contador.
- **5 disparadores de escena**, **1 acción de escena** y **2 widgets** (abajo), un botón **Probar la conexión**.
- Cuatro idiomas en todo: inglés, francés, alemán, español.

## Cómo funciona

![Arquitectura: el contenedor de la integración lee la tarjeta Wi-Fi del inversor por el puerto TCP 8899 y publica dispositivos, estados, eventos y widgets en Gladys (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[contenedor gladys-rct-power]
  I -- "dispositivos, estados cambiados, eventos de escena, widgets" --> G
  I -- "TCP 8899: tramas READ, una sesión corta por lectura" --> R[tarjeta Wi-Fi del inversor RCT Power]
  R -- "tramas RESPONSE: potencias, contadores, estado, fallos" --> I
  S[(/data/state.json)] -- "inversores encontrados" --> I
```

De la dirección escrita a una escena:

```mermaid
sequenceDiagram
  participant U as Usuario
  participant G as Gladys
  participant I as Integración
  participant R as Inversor
  U->>G: Direcciones de los inversores: 192.168.1.50
  G->>I: configuración
  I->>R: READ inverter_sn, android_description, battery.bms_sn…
  R-->>I: RESPONSE (n.º de serie, nombre, batería)
  I->>G: dispositivo descubierto
  U->>G: Descubrir, añadir el inversor
  loop cada 30 s (energía cada 5 min)
    I->>R: READ potencias, estado, fallos, battery.soc…
    R-->>I: tramas RESPONSE
    I->>G: estados cambiados
  end
  R-->>I: prim_sm.island_flag = 1 (corte de luz)
  I->>G: evento island_mode_changed (started)
```

### Transporte

Solo local: la tarjeta Wi-Fi del inversor por el puerto TCP 8899 de su red. Ningún dato sale de su red.

## Dispositivos y funciones

| Función                                 | Categoría / tipo                              | Unidad |
| --------------------------------------- | --------------------------------------------- | ------ |
| Estado, Fallos                          | `text` / `text`                               | —      |
| Potencia solar (cadena A, B)            | `energy-production-sensor` / power            | W      |
| Consumo de la casa                      | `energy-sensor` / power                       | W      |
| Potencia de red                         | `grid-sensor` / power (con signo)             | W      |
| Nivel de la batería                     | `battery-storage` / battery-level             | %      |
| Carga, descarga de la batería           | `battery-storage` / charge-, discharge-power  | W      |
| Estado de la batería                    | `text` / `text`                               | —      |
| Producción solar de hoy                 | `energy-production-sensor` / daily-production | kWh    |
| Consumo de la casa hoy                  | `energy-sensor` / index-today                 | kWh    |
| Índice de producción solar              | `energy-production-sensor` / index            | kWh    |
| Índice de consumo, vertido de red       | `grid-sensor` / input-, output-index          | kWh    |
| Índice de carga, descarga de la batería | `battery-storage` / charge-, discharge-index  | kWh    |
| Temperatura del disipador, batería      | `device-temperature-sensor` / decimal         | °C     |

Todas las funciones son de solo lectura. La potencia de red es positiva al consumir de la red y negativa al verter. La segunda cadena y la batería solo existen si el inversor las tiene.

## Disparadores, acciones de escena y widgets

![Ilustración generada de los dos widgets: las potencias en directo con el estado y los fallos, y la energía del día con la salud de la batería — no es una captura de pantalla](docs/assets/widgets.es.png)

| Tipo       | Clave                    | Uso                                                             |
| ---------- | ------------------------ | --------------------------------------------------------------- |
| Disparador | `inverter_state_changed` | Estado nuevo y anterior (filtro sobre el nuevo)                 |
| Disparador | `fault_raised`           | Aparece un fallo de la tabla del fabricante (número, texto)     |
| Disparador | `fault_cleared`          | Desaparece                                                      |
| Disparador | `island_mode_changed`    | Sin red con la batería (corte de luz), o vuelta                 |
| Disparador | `connection_changed`     | Sin respuesta tres lecturas seguidas (perdida), o vuelta        |
| Acción     | `read_values`            | Potencias, batería, energía del día, estado, fallos, un resumen |
| Widget     | `live`                   | Potencias en directo, batería, estado, fallos, modo sin red     |
| Widget     | `today`                  | Energía del día, autosuficiencia, salud de la batería           |

Ejemplos: cuando la batería supera el 95 % y la potencia solar 2000 W → encender el termo eléctrico; cuando el inversor pasa a funcionar sin red → enviar «Corte de luz» a su teléfono; cuando aparece un fallo → enviar `{{triggerEvent.data.fault_text}}`.

## Requisitos

- Gladys Assistant **5.3.0** o posterior (las instancias más antiguas no pueden instalarla).
- Un inversor RCT Power en la misma red que Gladys, con una dirección IP fija.

## Instalación

- **Desde la tienda**: Integraciones → RCT Power → Instalar.
- **Desde la URL del repositorio**: Integraciones → integración externa → `https://github.com/William-De71/gladys-rct-power`.
- **Modo desarrollador**: ejecute `npm start` con las variables que da Gladys (ver Desarrollo).

## Configuración

| Campo o botón                 | Por defecto | Significado                                                      |
| ----------------------------- | ----------- | ---------------------------------------------------------------- |
| Direcciones de los inversores | —           | `192.168.1.50`, varias separadas por comas, puerto 8899          |
| Intervalo de lectura          | 30 s        | 10, 15, 30 o 60 s para las potencias; contadores cada 5 minutos  |
| Idioma de los textos          | automático  | Nombres de las funciones, estados y textos pasados a las escenas |
| Probar la conexión            | —           | Lee cada inversor y muestra lo que responde                      |

## Uso

1. Escriba la dirección del inversor y pulse **Probar la conexión** (Integraciones → RCT Power → Configuración).
2. **Descubrir**, y añada el inversor.
3. Añada los widgets **Solar en directo** y **Solar de hoy** a un panel.
4. Escriba sus escenas: un fallo o un corte de luz en su teléfono, el termo eléctrico con el excedente solar.

## Desarrollo

```bash
npm install
npm test                       # node --test, solo 127.0.0.1
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg desde docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<idioma>.png
node scripts/fake-inverter.mjs # un inversor ficticio en 127.0.0.1:8899
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR` (que da Gladys en modo desarrollador), y la integración lee `TZ` (primera estimación del idioma). `DEBUG=gladys-integration-sdk` muestra los registros del SDK. Sin inversor, `node scripts/fake-inverter.mjs` responde como uno en el puerto 8899: escriba `127.0.0.1` en «Direcciones de los inversores».

Las pruebas cubren las tramas contra los ejemplos del documento de protocolo (CRC, escape, tramas largas y de instalación, tramas rotas, cada tipo), el cliente TCP contra el inversor ficticio en 127.0.0.1 (tramas ajenas, objetos mudos, un inversor que deja de responder, una sesión a la vez, direcciones), los dispositivos (campos exigidos por el descubrimiento, pares categoría / tipo, signos y unidades, cadenas y batería), los widgets (`validateWidgetContent`), el manifiesto, los cuatro idiomas, el script de release y toda la integración contra el Gladys falso del SDK (estados, ritmo de lectura, disparadores, inversor perdido, acción, botón, reinicio). `test/structure.test.js` congela todas las claves que guardan los usuarios.

## Proceso de release

![Pipeline de release (ilustración)](docs/assets/release-pipeline.svg)

Cada fusión en `main` lanza la CI y calcula la versión a partir de los [Conventional Commits](https://www.conventionalcommits.org/) desde la última etiqueta: `feat` → menor, `fix` / `perf` → parche, `!` o `BREAKING CHANGE` → mayor (una menor antes de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` solos no publican nada. Se genera la sección del changelog, se sube la etiqueta, se construye la imagen multiarquitectura, `main` recibe el commit de release, se crea la GitHub Release y un último job comprueba la imagen pública, el validador de la tienda y el topic.

- El título de la pull request se convierte en el commit squash y luego en la línea del changelog: escríbalo en inglés, para el usuario (`pr-title.yml` lo comprueba). Nunca edite `CHANGELOG.md` a mano.
- La 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar.
- **Rama protegida**: los rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La release sube con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no arrancan con una etiqueta: la release los llama, o lánzelos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una release.
- Tras la primera release, haga público el paquete `ghcr.io` (Package settings → Change visibility), o Gladys no podrá descargarlo.

## Solución de problemas

Ver [docs/es.md](docs/es.md#solución-de-problemas). Informe de los problemas con las versiones de Gladys y de la integración, el modelo y el firmware del inversor, el resultado de «Probar la conexión» y los registros de la integración.

## Contribuir

Las issues y pull requests son bienvenidas. Ejecute `npm run format:check && npm run lint && npm test` antes de abrir una pull request, y mantenga sin cambios todos los identificadores externos y claves guardadas (ver [CLAUDE.md](CLAUDE.md)).

## Seguridad

Ver [SECURITY.md](SECURITY.md): informe de las vulnerabilidades en privado. El protocolo del inversor no tiene contraseña: cualquiera en su red puede leerlo, con o sin Gladys. Mantenga el inversor en su red local y nunca abra el puerto 8899 a Internet. La integración nunca escribe en el inversor.

## Capturas por venir

Las imágenes de arriba son ilustraciones, no capturas de pantalla. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (la dirección y «Probar la conexión»), `discovery.png` (el inversor encontrado), `device.png` (sus funciones a mediodía), `scene.png` (un corte de luz enviado al teléfono).

## Licencia

[Apache License 2.0](LICENSE) — ver también [NOTICE](NOTICE). El protocolo viene del documento publicado por RCT Power GmbH; no se ha copiado código. RCT Power es una marca de RCT Power GmbH, citada aquí solo para indicar con qué inversores funciona la integración. Gracias a la documentación y al SDK de Gladys.
