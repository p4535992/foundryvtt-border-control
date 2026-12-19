# Changelog

All notable changes to Border Control are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [14.0.1] - 2026-12-19

### Fixed

- Package only runtime files from `src/` and compiled packs. Keep the wiki, tests and repository documents out of the module ZIP.

## [14.0.0] - 2026-12-18

### Added

- Token configuration tab with per-token border flags: disable the border and set the custom inner and outer colors, each control with its own inline hint.
- Token HUD control to toggle the border of every controlled token, with a context menu for the custom colors.
- Border color source setting that follows either the token disposition or the actor folder color.
- Public API access to the border renderer through `game.modules.get("border-control").api.border` and `api.refreshBorders()`.
- Public API to read and write every module setting (`getSettings`, `getSetting`, `setSetting`, `setSettings`) and the per-token border flags (`getTokenFlags`, `setTokenFlags`), validating keys before writing.
- Hidden token border opacity setting (`hiddenTokenAlpha`), defaulting to the core hidden token alpha.
- Dynamic Token Ring awareness: a token with the core ring keeps the ring as its border, and the module inner color is returned as the ring color through the public `Token.prototype.getRingColors` hook.
- Module settings window, reset-to-defaults menu and native query service inherited from the module template.

### Changed

- Rebuilt the module on the Foundry VTT v14 module template: ESM sources, Vite build, ApplicationV2 windows, typed declarations and release tooling.
- Border rendering uses the PixiJS v7 graphics API shipped with Foundry 14 (`lineStyle` followed by `drawCircle`, `drawEllipse`, `drawPolygon` or `drawRoundedRect`), because Foundry replaces `PIXI.Graphics` with the smooth graphics implementation, which has no `stroke()` shortcut.
- Border shapes follow the shape computed by the core Token class (`token.shape`), including ellipse and trapezoid tokens; the grid polygon and the rounded rectangle remain as fallbacks.
- `foundry.canvas.placeables.Token.prototype._getBorderColor` and `foundry.canvas.placeables.Token.prototype.getRingColors` are registered as `WRAPPER`s that always call the wrapped core lookup, while `foundry.canvas.placeables.Token.prototype._refreshBorder` stays an `OVERRIDE`; the namespaced Token class replaces the global `Token` alias that Foundry 14 deprecates.
- The border `Graphics` is stacked above the sibling border containers of the same token, so the module border covers the token-factions frame where the two overlap, while it stays below the token bars and nameplate; `Token.prototype._refreshState` is wrapped to re-apply the order after the core resets it, and the hover highlight is preserved.
- Border color, width, offset, grid scaling, zoom scaling and permanent borders are configurable through module settings.
- A hidden token keeps its border at the `hiddenTokenAlpha` opacity (0.5 by default, matching the core hidden token alpha). The `updateToken` hook redraws the border when the `hidden` state or the module flags change, because Foundry 14 refreshes the border only for the `hidden` state, and the border path is drawn even while the token is not visible, as the core does, so the border is already in place when the token becomes visible again.
- Token configuration and HUD controls are injected from the generic `render` hook as well as the legacy render hooks, skip elements they already added, and the token configuration tab removes the panel of a previous render before inserting the fresh one.

### Fixed

- The permanent border setting shows the border of every token as if it were hovered, because the core shows the border only for controlled or hovered tokens; a hidden token keeps the hidden token opacity, and secret tokens, disabled borders and Dynamic Token Rings are left to their own rules.
- The border `Graphics` is positioned at the token origin instead of the token document position, so the border is drawn on its token instead of twice as far from the scene origin.
- The Dynamic Token Ring receives the module inner color on systems whose Token class overrides `getRingColors` without calling the core method, as dnd5e does: the lookup is wrapped on the token instance and the ring visuals are configured again.
- The border color is selected directly from the settings and token flags instead of being recovered by comparing the color returned by the core lookup, so another module that wraps the color lookup no longer hides the border and tokens sharing a color keep the right outer color.
- Hexagonal token borders no longer drift away from the cell when the token is not at the scene origin.
- Setting changes redraw every token border instead of leaving stale geometry on the canvas.
- The token configuration tab no longer accumulates a Border Control panel on every save: the stale panel is removed before the new one is inserted, so the disable checkbox keeps a single value instead of an array.
- The `_getBorderColor` wrapper always calls the wrapped core lookup, because libWrapper unregisters a `WRAPPER` that does not chain it; the token configuration flag path no longer loses the border when the wrapper is dropped.
- The border survives the token configuration preview: the sheet hides the real token while it edits a preview clone, and the border is drawn again when the sheet closes.
- `api.setTokenFlags()` clears a token flag with the Foundry 14 `ForcedDeletion` operator instead of the removed `-=` key syntax.
- Idle tokens on the active token layer keep their disposition colors, because Foundry 14 raises `highlightObjects` only while the highlight key is held.

### Removed

- The hard dependency on libWrapper: the module uses libWrapper when it is active and a built-in fallback otherwise.
- The legacy `module.js` entry point, the old settings module and the `token-config.html` template.

## Earlier releases

### 12.0.2

- Add zoomScaling feature.

### 12.0.0-1

- Update for v12.
- Fix compatibility issues reported against v11.

### 2.2.3

- Update manifest for v12.

### 2.2.2

- Fix hexagonal grid border.

### 2.2.1

- Bug fixes for token border colors.

### 2.1.1-2

- Update for v11.

### 2.0.2

- First rewritten release for Foundry VTT v10.

### 2.0.0

- Complete rewrite of the code.

### 1.3.02

- Update for v9.

### 1.2.05

- Fix for player accounts loading into a black screen.
- Fix for cursors not being set correctly on hidden tokens.

[14.0.1]: https://github.com/p4535992/foundryvtt-border-control/releases/tag/14.0.1
[14.0.0]: https://github.com/p4535992/foundryvtt-border-control/releases/tag/14.0.0
