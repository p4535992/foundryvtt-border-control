# Border Control

> [!NOTE]
> Please [report any issues or feature requests here](https://github.com/p4535992/foundryvtt-border-control/issues)!

[![Latest release](https://img.shields.io/github/v/release/p4535992/foundryvtt-border-control?style=for-the-badge)](https://github.com/p4535992/foundryvtt-border-control/releases/latest)
[![Foundry VTT](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-border-control%2Fmain%2Fsrc%2Fmodule.json&query=%24.compatibility.verified&label=Foundry%20VTT&color=orange&style=for-the-badge)](https://foundryvtt.com/)
[![Latest release downloads](https://img.shields.io/github/downloads/p4535992/foundryvtt-border-control/latest/module.zip?label=Downloads%20%28latest%29&color=2b82fc&style=for-the-badge)](https://github.com/p4535992/foundryvtt-border-control/releases/latest)
[![Total downloads](https://img.shields.io/github/downloads/p4535992/foundryvtt-border-control/total?label=Downloads%20%28total%29&style=for-the-badge)](https://github.com/p4535992/foundryvtt-border-control/releases)
[![GitHub issues](https://img.shields.io/github/issues-raw/p4535992/foundryvtt-border-control?style=for-the-badge)](https://github.com/p4535992/foundryvtt-border-control/issues)
[![Forge installs](https://img.shields.io/badge/dynamic/json?label=Forge%20Installs&query=package.installs&suffix=%25&url=https%3A%2F%2Fforge-vtt.com%2Fapi%2Fbazaar%2Fpackage%2Fborder-control&color=006400&style=for-the-badge)](https://forge-vtt.com/bazaar#package=border-control)
[![Foundry Hub endorsements](https://img.shields.io/endpoint?logoColor=white&url=https%3A%2F%2Fwww.foundryvtt-hub.com%2Fwp-json%2Fhubapi%2Fv1%2Fpackage%2Fborder-control%2Fshield%2Fendorsements&style=for-the-badge)](https://www.foundryvtt-hub.com/package/border-control/)

[![JavaScript](https://img.shields.io/badge/source-JavaScript-f7df1e)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Vite](https://img.shields.io/badge/build-Vite-646cff)](https://vite.dev/guide/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Support development:** [![Patreon](https://img.shields.io/badge/Patreon-Support-ff424d)](https://www.patreon.com/p4535992)

<!-- Keep this README focused on using the module. See wiki/development.md#readme-guidelines. -->

Border Control is a module for Foundry Virtual Tabletop that customizes the native token border. Choose inner and outer disposition colors, follow the token's own shape or force a circular border, and adjust the thickness, offset and scaling. The GM can hide or recolor borders from the token HUD or the token configuration window.

Unlike a separate faction frame, Border Control replaces the core border drawing and retains Foundry's normal token border behavior, with an option to keep borders permanently visible. Tokens using a core Dynamic Token Ring keep their native ring.

This is a maintained Foundry VTT 14 port of [Border-Control](https://github.com/kandashi/Border-Control) by Kandashi.

![Illustration of colored token borders](wiki/images/Border%20Control.png)

_Illustrative screenshot from an earlier version._

[Documentation](wiki/README.md) · [API](wiki/api/api.md) · [Changelog](CHANGELOG.md)

## Features

- **Disposition colors:** configure inner and outer colors for controlled, friendly, hostile, neutral, party and secret tokens. Each client can use its own disposition palette.
- **Actor folder colors:** choose actor folder colors instead of disposition colors.
- **Native border shapes:** follow Foundry's circular, elliptical, rectangular or hexagonal token geometry, or force circular borders.
- **Dynamic Token Rings:** preserve the native ring and pass the module's selected inner color to its ring color lookup.
- **Visibility and scaling:** adjust the border width, offset, grid scaling, texture scaling, zoom scaling and hidden token border opacity.
- **Permanent borders:** show eligible token borders without hovering and double the width of controlled tokens.
- **Token configuration and HUD:** hide the border for an individual token, set its custom colors, or apply changes to multiple selected tokens from the GM's HUD.
- **Public API and optional integrations:** access module settings and token flags, with optional libWrapper integration and a socketlib-style compatibility adapter over Foundry's native queries.

## Installation

Install the module through the Foundry add-on browser when available, or use the following manifest URL:

```text
https://github.com/p4535992/foundryvtt-border-control/releases/latest/download/module.json
```

1. In Foundry's **Setup** screen, open **Add-on Modules** and select **Install Module**.
2. Paste the manifest URL into **Manifest URL** and click **Install**.
3. Launch your world and enable **Border Control** under **Manage Modules**.

For a specific version, use the `module.json` asset from its [release page](https://github.com/p4535992/foundryvtt-border-control/releases).

[libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) is recommended when other modules also modify the core token border methods. It is not required: a basic compatibility shim is bundled with the module.

## Usage

### Choose border colors

Open **Configure Settings → Border Control** and select a source in **Generate token faction color from**:

| Color source            | Behavior                                                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| A token's disposition   | Uses the configured inner and outer disposition colors, subject to ownership and Foundry's highlight state.                                       |
| An actor's folder color | Uses the actor folder color and the configured actor folder external color when the token is highlighted; otherwise, the neutral palette is used. |

The active token layer, hover and Foundry's highlight controls determine when disposition colors are displayed. Controlled tokens and tokens owned by the current player receive the controlled color in disposition mode. A secret disposition is not revealed by its secret color to a user who does not own the token.

The disposition palette is client-scoped, so different users can choose different colors without changing the world settings. Token-specific custom colors override the normal color selection.

### Configure border appearance and visibility

By default, the module follows Foundry's token shape. Enable **Circular borders** to force a circular outline. Adjust **Override default border width**, **Border offset**, **Grid scaling**, **Zoom scaling** and **Scale borders** to control the appearance at different token sizes and zoom levels.

Enable **Permanent border** to keep eligible ordinary borders visible without hovering, even when the usual highlight would be inactive. Controlled tokens receive a double-width border. Secret tokens, disabled borders and Dynamic Token Rings retain their own visibility and rendering rules.

A hidden token that the GM can see uses **Hidden token border opacity** (0.5 by default). Tokens invisible to a player do not display a visible border on that player's canvas.

### Customize a single token

Open the token configuration window and select the **Border Control** tab. It contains:

- **Hide the border of this token:** disable the module's border for that token.
- **Inner border color:** choose the custom inner stroke color.
- **Outer border color:** choose the custom outer stroke color.

A non-black inner color activates the custom color pair. Reset the inner color to `#000000` to return to the configured color source; black is also the default outer stroke for a custom pair. There are no frame or base opacity controls in this tab.

### Use the token HUD

The GM can select one or more tokens and open the token HUD. If **Border HUD element** is enabled:

- **Left-click** the Border Control button to toggle the border of the selected tokens.
- **Right-click** the same button to open the custom color dialog. Apply the two selected colors to all controlled tokens, or cancel to leave them unchanged.

The HUD button's position can be configured in the module settings.

![Example of the Border Control token HUD](wiki/images/Border_Control_HUD.PNG)

_Illustrative screenshot from an earlier version; the Foundry VTT 14 interface may look different._

## Module settings

**World** settings affect the shared world; **Client** settings affect the current user's local palette or diagnostics. Defaults shown below are registered defaults, not necessarily values already saved in an existing world.

| Setting                           | Scope  | Default               | Description                                                              |
| --------------------------------- | ------ | --------------------- | ------------------------------------------------------------------------ |
| Enable Border Control             | World  | On                    | Enable the native border replacement. Changing this requires a reload.   |
| Generate token faction color from | World  | Token disposition     | Select disposition or actor folder colors.                               |
| Remove borders                    | World  | None                  | None, Non owned or All.                                                  |
| Permanent border                  | World  | Off                   | Keep eligible borders visible and double the width of controlled tokens. |
| Override default border width     | World  | Core border thickness | Set the stroke width in pixels.                                          |
| Grid scaling                      | World  | Off                   | Scale the border width relative to a 100 px grid.                        |
| Border offset                     | World  | 0 px                  | Move the border relative to the token edge.                              |
| Circular borders                  | World  | Off                   | Force a circular outline.                                                |
| Zoom scaling                      | World  | On                    | Scale the border thickness with the canvas zoom.                         |
| Scale borders                     | World  | Off                   | Follow the token texture scale.                                          |
| Hidden token border opacity       | World  | 0.5                   | Hidden token border opacity, from 0 to 1.                                |
| Border HUD element                | World  | On                    | Show the border toggle in the GM's token HUD.                            |
| HUD column                        | World  | Right                 | Left or right.                                                           |
| HUD top or bottom                 | World  | Bottom                | Top or bottom of the chosen column.                                      |
| Color: actor folder external      | World  | `#000000`             | Outer border color for the actor folder color source.                    |
| Enable debug logging              | Client | Off                   | Write additional module messages to the current browser console.         |

The following palette settings are **client-scoped**. Inner defaults use Foundry's configured disposition colors when available; the listed hex values are the module's fallbacks.

| Color      | Fallback inner color | Default external color |
| ---------- | -------------------- | ---------------------- |
| Controlled | `#FF9829`            | `#000000`              |
| Hostile    | `#E72124`            | `#000000`              |
| Friendly   | `#43DFDF`            | `#000000`              |
| Neutral    | `#F1D836`            | `#000000`              |
| Party      | `#33BC4E`            | `#000000`              |
| Secret     | `#A612D4`            | `#000000`              |

The GM can restore the module's visible settings through **Reset settings to default**. The reset does not remove per-token customizations.

## API

The public API is available at `game.modules.get("border-control").api`.

All information about the API, readiness, settings, token flags, border refresh and native Foundry query service can be found in the [API reference](wiki/api/api.md). Integrations migrating from socketlib can also consult the [socketlib migration guide](wiki/socketlib-migration.md).

## Compatibility

| Component           | Support                                                                                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundry VTT         | Version 14 only, according to the current manifest.                                                                                                       |
| Game systems        | No required game system. Runtime checks are documented for D&D5e 6.1.2 on Foundry 14.371.                                                                 |
| Token geometry      | Square, circular, elliptical and hexagonal shapes, following Foundry's token geometry.                                                                    |
| Dynamic Token Rings | Native ring retained, with module-selected ring color. Verified with D&D5e 6.1.2 in the documented runtime checks.                                        |
| libWrapper          | Recommended, not required. A basic bundled shim provides fallback wrapper support.                                                                        |
| socketlib           | Not required. Native Foundry queries are used, with an optional socketlib-style compatibility adapter.                                                    |
| Token Factions      | Tested together with Token Factions 14.0.0: Border Control draws above the faction frame where they overlap and normally below token bars and nameplates. |

See the [verification record](wiki/verification.md) for the scenarios tested on Foundry 14.371. Other versions of Foundry or combinations of third-party rendering modules are not claimed as verified.

## Issues

Report bugs or request features through the [Issue Tracker](https://github.com/p4535992/foundryvtt-border-control/issues). Please include the Foundry version, game system and version, module version, reproduction steps, and relevant screenshots or browser console errors. Enable the module's debug setting when additional logs are needed.

## License

This package is distributed under the [MIT License](LICENSE) and is subject to the [Foundry Virtual Tabletop End User License Agreement](https://foundryvtt.com/article/license/), including the Limited License for Package Development.

Third-party attribution and applicable license terms are recorded in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). In particular:

- The original [Border-Control](https://github.com/kandashi/Border-Control) module by Kandashi uses the [MIT License](https://github.com/kandashi/Border-Control/blob/master/LICENSE).
- The original module template by Derek Fredrickson is credited in the [project MIT license](LICENSE).
- The bundled libWrapper compatibility shim is distributed under the [MIT License](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/shim/LICENSE), copyright © 2021 Rui Pinheiro.
- The separately installed, optional [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) module uses the [GNU LGPLv3](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/LICENSE).
- The token configuration tab follows the approach of [injectConfig](https://github.com/theripper93/injectConfig) by theripper93 ([MIT License](https://github.com/theripper93/injectConfig/blob/main/LICENSE)); the original library is not bundled.

Preserve the applicable copyright and license notices when redistributing the software.

## Credits

- **Kandashi** — original [Border-Control](https://github.com/kandashi/Border-Control) module.
- **theripper93** — the [injectConfig](https://github.com/theripper93/injectConfig) tab-injection approach.
- **Derek Fredrickson** — original module template.
- **Rui Pinheiro** — libWrapper compatibility shim.
- **p4535992** — maintenance and the Foundry VTT 14 port.

Thanks to everyone who contributes feedback, bug reports and improvements.
