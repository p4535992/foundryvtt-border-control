# Border Control

![Latest Release Download Count](https://img.shields.io/github/downloads/p4535992/foundryvtt-border-control/latest/module.zip?color=2b82fc&label=DOWNLOADS&style=for-the-badge)
[![Forge Installs](https://img.shields.io/badge/dynamic/json?label=Forge%20Installs&query=package.installs&suffix=%25&url=https%3A%2F%2Fforge-vtt.com%2Fapi%2Fbazaar%2Fpackage%2Fborder-control&colorB=006400&style=for-the-badge)](https://forge-vtt.com/bazaar#package=border-control)
![Foundry Core Compatible Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-border-control%2Fmain%2Fsrc%2Fmodule.json&label=Foundry%20Version&query=$.compatibility.verified&colorB=orange&style=for-the-badge)
![Latest Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-border-control%2Fmain%2Fsrc%2Fmodule.json&label=Latest%20Release&prefix=v&query=$.version&colorB=red&style=for-the-badge)
[![Foundry Hub Endorsements](https://img.shields.io/endpoint?logoColor=white&url=https%3A%2F%2Fwww.foundryvtt-hub.com%2Fwp-json%2Fhubapi%2Fv1%2Fpackage%2Fborder-control%2Fshield%2Fendorsements&style=for-the-badge)](https://www.foundryvtt-hub.com/package/border-control/)
![GitHub all releases](https://img.shields.io/github/downloads/p4535992/foundryvtt-border-control/total?style=for-the-badge)

[![JavaScript](https://img.shields.io/badge/source-JavaScript-f7df1e)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Vite](https://img.shields.io/badge/build-Vite-646cff)](https://vite.dev/guide/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<!--
Maintainers and AI assistants, keep this README focused on using the module.
Follow wiki/development.md#readme-guidelines for all projects based on this template.
-->

## Summary

Border Control redraws the border of every token on the canvas so a table can tell tokens apart at a glance. Each disposition gets its own inner and outer color, borders can be circular or follow the grid cell, and the token HUD switches the border of the selected tokens on and off without editing the scene.

The module replaces the core token border drawing and leaves the rest of the token rendering untouched. It works on square and hexagonal grids and needs no system-specific code.

[Browse the guides](wiki/README.md) · [Explore the API](wiki/api/api.md) · [Read the changelog](CHANGELOG.md)

## Features

- **Disposition colors.** Controlled, friendly, neutral, hostile, party and secret tokens each use a configurable inner and outer color. The defaults follow the core disposition colors.
- **Border shapes.** Follow the token shape computed by Foundry, so round, elliptical, hexagonal and rectangular tokens keep their own outline, or force a circle for every token.
- **Dynamic Token Rings.** A token that uses the core Dynamic Token Ring keeps the ring as its border and receives the module inner color as the ring color.
- **Hidden tokens.** A hidden token keeps its border at the configured hidden token opacity (50% by default) so the border fades together with the token; a token that is not visible to the user gets no border.
- **Width, offset and scaling.** Set the border width, an external offset, grid-size scaling, texture-scale following, zoom scaling and a permanent border for every token.
- **Per-token overrides.** The token configuration window gains a **Border Control** tab with a flag that disables the border and custom inner and outer colors with frame and base opacity.
- **Token HUD toggle.** A GM can toggle the border of every controlled token from the HUD. A right click on the same button opens the custom color dialog.
- **Color source.** Border colors follow either the token disposition or the actor folder color.
- **libWrapper support.** The module uses [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) when it is active, which keeps other modules in the border color chain, and a bundled compatibility shim otherwise.
- **Public API.** Macros and other modules read and write every module setting and the per-token border flags through `game.modules.get("border-control").api`.

## Requirements

- Foundry Virtual Tabletop **14** (verified on version 14).
- No system dependency. [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) is recommended, not required.

## Installation

Use Foundry’s add-on browser when the module is listed there. You can also install it manually.

1. Copy the manifest URL `https://raw.githubusercontent.com/p4535992/foundryvtt-border-control/main/src/module.json`. For a specific release, use the link to its `module.json` asset.
2. Open **Setup → Add-on Modules → Install Module** in Foundry.
3. Paste the link into **Manifest URL** and select **Install**.
4. Open your world and enable the module under **Manage Modules**.

For an offline installation, extract the release’s `module.zip` into `Data/modules/` and enable the module in your world.

## Usage

Open **Configure Settings → Border Control** to configure the module. World settings change the borders for every client; the color settings are stored per client, so a player can keep a different palette.

| Setting                           | Scope  | What it does                                                                                                                              |
| --------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Enable Border Control             | World  | Draws borders from the token disposition or the actor folder color. Requires a reload.                                                    |
| Remove borders                    | World  | **None** keeps every border, **Non owned** removes it from tokens the user does not own, **All** removes every border.                    |
| Permanent border                  | World  | Shows every border as if the token were hovered; hidden tokens keep the hidden token opacity. Controlled tokens get double-width borders. |
| Override default border width     | World  | Stroke width in pixels. Defaults to the core border thickness.                                                                            |
| Grid scaling                      | World  | Scales the border width with the grid size, based on a 100 px grid.                                                                       |
| Border offset                     | World  | Moves the border away from the token edge, in pixels.                                                                                     |
| Circular borders                  | World  | Draws a circle instead of following the grid shape.                                                                                       |
| Zoom scaling                      | World  | Scales the border width with the canvas zoom.                                                                                             |
| Scale borders                     | World  | Scales the border with the token texture scale.                                                                                           |
| Hidden token border opacity       | World  | Opacity of the border of a token hidden from the players, from 0 to 1. Defaults to 0.5.                                                   |
| Border HUD element                | World  | Adds the border toggle to the token HUD.                                                                                                  |
| HUD column                        | World  | Left or right HUD column that hosts the button.                                                                                           |
| HUD top or bottom                 | World  | Places the button at the top or the bottom of the column.                                                                                 |
| Color: controlled … Color: secret | Client | Inner color for each disposition.                                                                                                         |
| Color: … external                 | Client | Outer color for each disposition.                                                                                                         |
| Color: actor folder external      | World  | Outer color used when the color source is the actor folder color.                                                                         |
| Generate token faction color from | World  | Uses a token’s disposition or an actor’s folder color.                                                                                    |

The **Border Control** tab of the token configuration window stores per-token overrides: **Disable Border Control disposition**, the custom inner and outer colors, and the frame and base opacity of the custom color. The HUD button toggles the border of every controlled token, and a right click on it opens the custom color dialog.

GMs can also restore the module defaults from **Configure Settings → Border Control → Reset settings to default**. The **Enable debug logging** client setting writes extra module messages to the browser console.

## Issues

To report a bug or request a feature, visit the project’s [GitHub Issues page](https://github.com/p4535992/foundryvtt-border-control/issues) and search for similar issues. If you don’t find a match, select **New issue**.

## Credits

- **Kandashi** — original Border Control module.
- **p4535992** — maintenance and the Foundry VTT v14 port.

## License

See **[Third-party notices](THIRD_PARTY_NOTICES.md)** for the shim’s MIT notice, the optional module’s LGPLv3 license, and Foundry’s platform terms.

- **Border Control** — MIT License. Copyright (c) 2025 p4535992. See the [project license](LICENSE).
- **Original Border Control module** — MIT License, by Kandashi. See the [upstream license](https://github.com/kandashi/Border-Control/blob/master/LICENSE).
- **Module template** — MIT License. Copyright (c) 2025 Derek Fredrickson. See the [project license](LICENSE).
- **Bundled libWrapper shim** — MIT License. Copyright © 2021 fvtt-lib-wrapper Rui Pinheiro. See the [upstream shim license](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/shim/LICENSE).
- **Optional libWrapper module** — the separately installed library uses the GNU Lesser General Public License, version 3. See the [libWrapper project](https://github.com/ruipin/fvtt-lib-wrapper) and its [license](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/LICENSE).
- **Foundry Virtual Tabletop** — the platform has its own [End User License Agreement](https://foundryvtt.com/article/license/), including the Limited License for Package Development.

Keep the licenses and attribution notices with any copy you distribute.

### MIT terms for the module, template and bundled shim

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
