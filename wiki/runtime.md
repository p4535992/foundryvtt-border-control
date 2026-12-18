# Runtime architecture

The runtime is JavaScript ES modules targeting Foundry VTT 14. Foundry loads the generated `module.js` declared by the manifest. Vite bundles the runtime, compiles Sass, and prepares static resources. The settings application and native query service are ordinary module features; neither needs socketlib or an installed libWrapper module.

## Source layout

| Path                                           | Responsibility                                                                                |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `src/module.json`                              | Package identity, compatibility, resource paths, and source version                           |
| `src/module.js`                                | Stylesheet import and one call to register lifecycle hooks                                    |
| `src/scripts/constants.js`                     | Literal `MODULE_ID`, `MODULE_TITLE`, and `MODULE_VERSION`; derived paths and translation keys |
| `src/scripts/border-control.js`                | `BorderFrame`: border drawing, token configuration tab, HUD toggle, and custom color dialog   |
| `src/scripts/border-settings.js`               | Border Control world and client settings, plus the reset-to-default action                    |
| `src/scripts/lib/border-utils.js`              | Setting readers, color normalization, and rendered-element helpers                            |
| `src/scripts/models/border-control-graphic.js` | `BorderControlGraphic` inner and outer color pair                                             |
| `src/scripts/hooks/`                           | Foundry `init`, `setup`, and `ready` handlers                                                 |
| `src/scripts/api.js`                           | `ModuleApi`, readiness, status, and settings-window access                                    |
| `src/scripts/module-registry.js`               | API attachment and guarded runtime socket alias                                               |
| `src/scripts/socket/module-socket.js`          | `ModuleSocket`, backed by native Foundry queries                                              |
| `src/scripts/socket/handlers.js`               | Named remote actions and their authorization policies                                         |
| `src/scripts/socket/socketlib-proxy.js`        | Opt-in socketlib-style instance methods over the native service                               |
| `src/scripts/settings.js`                      | Registration and access for the real client debug setting                                     |
| `src/scripts/handlebars-helpers.js`            | Module-scoped template helper registration during init                                        |
| `src/scripts/logger.js`                        | Module diagnostics and user-facing error reporting                                            |
| `src/scripts/applications/module-settings.js`  | `ModuleSettingsApplication`                                                                   |
| `src/scripts/wrappers.js`                      | libWrapper registrations for the border refresh, border color and ring color lookups          |
| `src/scripts/lib/libwrapper-shim.js`           | Attributed, limited libWrapper fallback                                                       |
| `src/lang/`                                    | Translation JSON authored under the `border-control` root                                     |
| `src/templates/module-settings.hbs`            | Settings application template                                                                 |
| `src/templates/token-config.hbs`               | Border Control tab of the token configuration window                                          |
| `src/styles/module.scss`                       | Styles scoped using injected `$module-id`                                                     |
| `src/assets/`                                  | Static assets, including the reusable module icon                                             |

Keep feature logic in the component that owns it. Add focused service or feature directories as the module grows. The module needs no service container or additional event bus.

## Identity and generated resources

Only `src/module.json`, `package.json`, and `src/scripts/constants.js` need manual identity edits. Keep the three versions identical, the package name equal to the module id and `MODULE_ID`, and the manifest title equal to `MODULE_TITLE`. Constants are explicit exported string literals; paths, query names, and localization keys derive from them.

The translation root is `border-control`. Build, watch, and hot mode validate it against the manifest and preserve the original JSON. Sass receives `$module-id` from Vite, so `.#{$module-id}` scopes the generic `.module-settings` styles. Application class names and template filenames remain generic. See [configuration](configuration.md) for the identity contract.

Release packaging preserves the source version and generates release URLs. The API reports the installed package version, with `MODULE_VERSION` as a development fallback.

## Initialization and readiness

| Stage   | Work                                                                                                                                                            |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `init`  | Attach `ModuleApi`, register the client debug and Border Control settings, register Handlebars helpers, and register named query handlers on every client       |
| `setup` | Read the debug preference, configure module logging, and register the border overrides when **Enable Border Control** is on                                     |
| `ready` | Preload the settings and token configuration templates, activate the socket service, expose its runtime alias, register the border hooks, and resolve readiness |

Foundry does not await promises returned by hook callbacks. The API therefore owns a `whenReady` promise. Add new asynchronous startup work to this sequence before marking the module ready.

The API is available after `init` at the public path:

```js
const api = game.modules.get(MODULE_ID).api;
await api.whenReady;
await api.openSettings();
```

Import `MODULE_ID` from the constants module when writing module source. In a browser console, substitute the literal id from your manifest. Integrations initialized before this module should look up the API from their `ready` hook or observe `MODULE_ID + ".ready"`.

| API member                    | Contract                                                                      |
| ----------------------------- | ----------------------------------------------------------------------------- |
| `id`                          | Module id                                                                     |
| `title`                       | Module title                                                                  |
| `version`                     | Installed package version, with the literal source constant as fallback       |
| `ready`                       | Whether initialization completed successfully                                 |
| `status`                      | `initializing`, `ready`, or `failed`                                          |
| `error`                       | Preserved initialization error, or `null`                                     |
| `whenReady`                   | Promise resolving to the API or rejecting with the initialization failure     |
| `open()`                      | Wait for readiness and render the settings application                        |
| `openSettings()`              | Alias for `open()`                                                            |
| `getStatus()`                 | Read-only status snapshot                                                     |
| `border`                      | The `BorderFrame` class that draws the borders and holds the token controls   |
| `refreshBorders()`            | Redraw the border of every token on the canvas                                |
| `getSettings()`               | Read every module setting keyed by setting key                                |
| `getSetting(key)`             | Read one module setting; an unknown key throws                                |
| `setSetting(key, value)`      | Wait for readiness, write one setting and return the stored value             |
| `setSettings(values)`         | Validate every key, write the settings and return the stored values           |
| `getTokenFlags(token)`        | Read the border flags stored on a token document                              |
| `setTokenFlags(token, flags)` | Write border flags and redraw the token; `null` removes the flag              |
| `socket`                      | Canonical `ModuleSocket` service; present from init, inactive until readiness |

The setting keys are the ones registered by `registerBorderSettings()` and `registerSettings()`; `setSetting()` and `setSettings()` reject any other key before writing, and the registered change handlers redraw the borders. `setTokenFlags()` accepts a `Token` placeable or a `TokenDocument`, validates the flag keys against `BORDER_FLAGS`, and writes them with one document update.

`getStatus()` returns `{ id, title, version, ready, status, socketActive, socketProvider }`. The provider is `"foundry"` while the service is active and `null` otherwise.

Concurrent opening calls share the same in-flight operation and application instance. Rendering failures permit a later opening attempt; initialization failures remain failures for that page session. Startup errors are reported, and the readiness promise retains the original rejection.

## Public socket access

Use **`game.modules.get(MODULE_ID).api.socket`** as the canonical service path. After readiness, while the service is active, the public convenience alias is **`game.modules.get(MODULE_ID).socket`**. Both refer to the same service instance.

```js
const module = game.modules.get(MODULE_ID);
const api = module.api;
await api.whenReady;

const socket = api.socket;
const runtimeAlias = game.modules.get(MODULE_ID).socket;
console.assert(runtimeAlias === socket && socket.active);

const gmStatus = await socket.executeAsGM("getStatus", {}, { timeout: 5000 });
console.log(gmStatus);
```

Foundry's `module.socket` field is also the core manifest flag. The source manifest keeps `"socket": true` as a boolean. The registry helper installs the runtime alias only when it finds an independent writable boolean property and confirms that `module.toObject(true).socket` and `module.toJSON().socket` remain boolean. It restores the original property if serialization changes and refuses unknown accessors.

This guard is a deliberate compatibility check, not evidence of completed Foundry runtime verification. Test the alias and manifest serialization on the actual supported build. The service uses native query APIs; enabling the raw module socket namespace in the manifest does not make raw messages part of this service.

## Native query contract

`ModuleSocket` is an original adapter over [CONFIG.queries](https://foundryvtt.com/api/v14/variables/CONFIG.queries.html), [User.query](https://foundryvtt.com/api/v14/classes/foundry.documents.User.html#query), and [User.queryMany](https://foundryvtt.com/api/v14/classes/foundry.documents.User.html#queryMany). It uses core request handling and timeouts.

Register each action on every client during `init`:

```js
moduleSocket.register(
    "readSummary",
    async (payload, { user }) => ({ requesterId: user.id, requested: payload.label }),
    {
        authorize: (user, payload) => user.active && typeof payload.label === "string",
    },
);
```

The service prefixes the action with `MODULE_ID + "."`. Action names start with a letter and contain only letters, digits, underscores, or hyphens. Duplicate or conflicting registrations are refused. Repeating the same registration is safe only when its handler, policy, and registry entry are unchanged.

The handler receives `(payload, { user })`. The authorization function receives `(user, payload)` and may be asynchronous; it must resolve to exactly `true`. Omitting it permits GM callers only. The base module registers only `getStatus`, with an explicit policy allowing active users to read its status. It registers that operation separately on the native and compatibility interfaces.

The service resolves the caller from core's query context back to the canonical active User in `game.users`. A claimed user id inside the payload never replaces that caller. Feature handlers must still validate operation-specific fields, ownership, and permissions before making changes. The current caller also needs the core [QUERY_USER permission](https://foundryvtt.com/api/v14/variables/CONST.USER_PERMISSIONS.html).

Payloads must be JSON objects or arrays, without cycles or class instances. Return a JSON value from the handler; use `null` when there is no result. Document instances, functions, undefined values, and Error objects are not serializable service results.

| Method                                                         | Behavior                                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `executeAsUser(action, userId, payload = {}, options = {})`    | Query one active user and return its result                                       |
| `executeAsGM(action, payload = {}, options = {})`              | Query the one user selected by `game.users.activeGM`; fail when none is available |
| `executeForUsers(action, userIds, payload = {}, options = {})` | Query a unique set of active users; duplicate ids are queried once                |
| `executeForEveryone(action, payload = {}, options = {})`       | Query all active users, including the current user                                |
| `executeForOthers(action, payload = {}, options = {})`         | Query active users other than the current user                                    |

`options.timeout` is a positive finite duration in milliseconds; the service default is 10,000 ms. Self-targeted calls use the same native query path and authorization checks. Unknown or inactive targets fail explicitly.

Multi-user methods return core's `Map<User, PromiseSettledResult>` unchanged. Inspect each outcome:

```js
const results = await api.socket.executeForEveryone("getStatus");
for (const [user, outcome] of results) {
    if (outcome.status === "fulfilled") console.log(user.name, outcome.value);
    else console.warn(user.name, outcome.reason);
}
```

These calls collect settled outcomes; they do not promise socketlib's fire-and-forget broadcast semantics. Errors propagate through core's promises or individual settled results. There are no automatic retries or alternate transports. A timeout is not a safe signal to repeat a write: the remote action may already have run. Define an explicit idempotency policy before adding retries to a mutating feature.

Socketlib remains useful for projects with different compatibility or API requirements. Its [current README](https://github.com/farling42/foundryvtt-socketlib/blob/develop/README.md) recommends considering native queries on Foundry 14+, and its [official package](https://foundryvtt.com/packages/socketlib) declares Foundry 14 compatibility. This starter has no socketlib dependency, fallback, or copied socketlib implementation.

## Opt-in SocketlibProxy

`ModuleSocket.compat` lazily creates and caches a `SocketlibProxy` backed by that service. Register compatibility handlers on every client inside `registerSocketHandlers` during init, then wait for `api.whenReady` before executing them. The starter registers its read-only `getStatus` operation on both interfaces during init, so both share the same readiness and lifetime.

After readiness, **`game.modules.get(MODULE_ID).socket.compat`** and **`game.modules.get(MODULE_ID).api.socket.compat`** refer to the same proxy. Its `active` and `provider` getters reflect the native service. It introduces no independent transport or socketlib readiness event.

The proxy's calls use variadic handler arguments. `executeAsGM` and `executeAsUser` await and return the result; `undefined` results are preserved. The `executeFor*` methods resolve after initiating native fan-out, including self-targeted queries, without awaiting remote handlers. Later failures go to an error reporter, with `logger.error` as the default. Use the unchanged native API when the caller needs per-user settled outcomes or explicit per-call timeout options.

Registration defaults to GM caller authorization. An explicit `authorize(user, ...args)` policy can permit other callers and must resolve to exactly `true`. Ordinary function handlers receive a frozen `this.socketdata.userId` from the canonical core caller; arrow functions retain lexical `this`. QUERY_USER, JSON serialization, native timeouts, and operation-specific permission checks still apply.

The [socketlib migration guide](socketlib-migration.md) lists the supported instance methods, handler-reference lookup, recipient selection, lifecycle helpers, and error behavior. This is an original API adapter, not a replacement for every socketlib integration or its global API.

## Settings application, localization, and styles

`ModuleSettingsApplication` uses Foundry's [ApplicationV2](https://foundryvtt.com/api/v14/classes/foundry.applications.api.ApplicationV2.html) with `HandlebarsApplicationMixin`. It renders `templates/module-settings.hbs`, shows the module identity and current debug state, and changes the real debug setting through `game.settings`.

Debug uses client scope and defaults to false. A player changing it changes that client's diagnostics, not shared world behavior or global hook debugging. Setting definitions are registered during init; saved values are read from setup onward.

The application builds localization keys and resource paths from the constants module. It uses Foundry's built-in `localize` helper. Its generic `ModuleSettingsApplication` class, template filename, and `.module-settings` styles remain reusable after an identity change.

### Writing templates and helpers for Foundry 14

Author application parts as HTML in `.hbs` files under `src/templates/`. Give each part a single outer HTML element and list its template path in `static PARTS` on a class extending `HandlebarsApplicationMixin(ApplicationV2)`. Prepare values in `_prepareContext` and use `_preparePartContext` for part-specific data. For an HTML string outside an application, call `foundry.applications.handlebars.renderTemplate(path, data)`. See [Foundry's application guide](https://foundryvtt.com/api/v14/modules/foundry.applications.html) and [core Handlebars helpers](https://foundryvtt.com/api/v14/modules/foundry.applications.handlebars.html).

For a reusable display transformation, add a function to `HandlebarsHelpers.helpers` in `src/scripts/handlebars-helpers.js`. The init hook registers each function as `<module-id>-<name>`. The starter registry is empty. For example, a module named `my-module` can add this entry to the class:

```js
static helpers = {
  uppercase: (text) => typeof text === "string" ? text.toUpperCase() : "",
};
```

Use it as `{{my-module-uppercase label}}`. Regular Handlebars expressions escape returned text. If you rename the module, update its helper names in your templates.

## Border rendering

The module replaces the core token border drawing instead of adding a second frame. `BorderFrame.newBorder()` clears `token.border`, positions it at the token origin, selects the border colors directly from the settings and token flags, and strokes the outer and inner layers with the PixiJS v7 `Graphics` API shipped with Foundry 14 (`lineStyle` followed by `drawCircle`, `drawEllipse`, `drawPolygon` or `drawRoundedRect`; Foundry replaces `PIXI.Graphics` with the smooth graphics implementation, which has no `stroke()` shortcut). `BorderFrame.selectBorderGraphic()` performs that selection for both the drawing and the color lookup, so no color is recovered by comparing hex values. `BorderFrame.newBorderColor()` returns the inner color of the same selection.

- Geometry comes from the settings: border width, grid scale, offset, zoom scaling, texture scale, circle borders, and permanent borders.
- **Permanent border** shows the border of every token as if it were hovered, because the core hides the border unless the token is controlled or hovered. `BorderFrame.applyPermanentBorder()` sets `border.visible` on the tokens the module draws, keeping the secret token rule, the hidden token opacity, the per-token disable flag and the Dynamic Token Ring ownership of the border. `BorderFrame.newBorderState()` applies it after the core state refresh, and `refreshTokens()` requests a state refresh so toggling the setting updates the visibility.
- The border follows `token.shape`, which the core Token class computes for the current grid and token configuration, so ellipse and trapezoid tokens keep their own outline. Circle, ellipse, polygon and rectangle shapes are read from the core shape and expressed relative to the token origin because the border `Graphics` is a child of the Token placeable, which already carries the token position. A shape expressed around the token center is shifted by half the token size; confirm the coordinate space on the installed Foundry build.
- The border is stacked above the sibling border containers of the same token. The core keeps `token.border` behind every other token child, so a module that draws its own frame inside the token, such as token-factions, would cover the border. `BorderFrame.stackBorder()` gives the border the same `zIndex` as the bars and the nameplate, which keeps it above the containers added at the start of the token children and below the bars and nameplate; the hover highlight (`zIndex` `Infinity`) set by the core is preserved. `BorderFrame.newBorderState()` re-applies the order, and the permanent border visibility, after `Token.prototype._refreshState`, which resets the border `zIndex` and hides the border of tokens that are not controlled or hovered.
- When the token exposes no usable shape, a single-cell hexagonal token falls back to the polygon returned by `Grid.getShape()`, and every other token falls back to a rounded rectangle.
- A token with a core Dynamic Token Ring (`token.hasDynamicRing`) keeps the ring as its border: `newBorder()` clears the border `Graphics` and stops, and `BorderFrame.newRingColors()` returns the module inner color as the ring color through the public `getRingColors()` hook. A system whose Token class overrides `getRingColors` without calling the core method, as dnd5e does, bypasses that wrapper, so `newBorder()` also wraps the lookup on the token instance once and re-runs `token.ring.configureVisuals()`; the ring background and every other ring color stay with the core and the other modules.
- A hidden token keeps the border at the **Hidden token border opacity** setting (`hiddenTokenAlpha`, default `0.5`, matching the core hidden token alpha), so the border fades together with the token. The value is clamped to 0–1 and falls back to `0.5` when it is not a number. The `updateToken` hook runs `BorderFrame.onTokenUpdated()`, which redraws the border when the `hidden` state or the module flags change, because Foundry 14 refreshes the border only when the `hidden` state changes. The path is drawn even while the token is not visible, as the core does, so the border is already in place when the token becomes visible again, for example after the token configuration preview is closed; a token the user cannot see renders no border.
- `BorderFrame.isBorderActive()` decides whether the module draws the border: it applies the **Remove borders** setting and the per-token disable flag. The token configuration tab and the HUD toggle are added by `renderTokenConfig` and `renderTokenHUD`, and by a generic `render` listener that filters on the application class name. Both paths are idempotent, so a client that fires both hooks still gets one tab and one button; `renderTokenConfig()` also removes the panel of a previous render, because the sheet replaces only its own parts and keeps the injected panel.
- `BorderFrame.refreshTokens()` redraws every placeable. It runs after a setting change and on `canvasPan` while zoom scaling is on.

## libWrapper integration

`src/scripts/wrappers.js` registers four wrappers while **Enable Border Control** is on. `foundry.canvas.placeables.Token.prototype._refreshBorder` is an `OVERRIDE` that runs `BorderFrame.newBorder`, because the module replaces the core drawing entirely. `foundry.canvas.placeables.Token.prototype._refreshState` is a `WRAPPER` that runs `BorderFrame.newBorderState`, which calls the core refresh and re-applies the border stacking order and the permanent border visibility. `foundry.canvas.placeables.Token.prototype._getBorderColor` is a `WRAPPER` that runs `BorderFrame.newBorderColor`, which returns the module color and calls the wrapped core lookup. `foundry.canvas.placeables.Token.prototype.getRingColors` is a `WRAPPER` that runs `BorderFrame.newRingColors`, which adds the module inner color as the ring color of a Dynamic Token Ring and keeps every other ring color returned by the wrapped lookup. The targets use the namespaced Token class instead of the global `Token` alias, which Foundry 14 deprecates. All four receive the token as `this`, which matches the v14 no-argument signatures of the core methods. The manifest recommends the lib-wrapper module because a `WRAPPER` keeps other modules in the chain and reports conflicts to the GM.

The adapter selects `globalThis.libWrapper` when available. Its attributed fallback supports basic methods and getters/setters through explicit property paths, preserving the wrapped context and result. It does not promise complete libWrapper priorities, conflict handling, or unregistration. Features needing the full library should declare that dependency.

A successful fallback registration logs a warning once and schedules a localized GM notification after Foundry is ready. Preserve the Rui Pinheiro attribution and the full notices in the distribution.

## Development reloads

CSS can update through Vite hot replacement. Runtime JavaScript, templates, translations, manifest, and asset changes use full-page reloads so registration and readiness restart coherently. There is no custom runtime HMR protocol or automatic rerender of other modules.

## Runtime smoke test

Use a licensed Foundry installation and a disposable world. Record the exact Foundry build and client roles in [verification](verification.md) before setting `compatibility.verified`.

1. Install the built ZIP or link the build, enable the module, and reload. Confirm clean initialization with a GM and player client.
2. Retrieve `game.modules.get(MODULE_ID).api`, await `whenReady`, and check its identity, ready status, and `getStatus()` snapshot.
3. Confirm that `game.modules.get(MODULE_ID).socket` is the active `api.socket` instance. Check that both `toObject(true).socket` and `toJSON().socket` still equal the manifest's boolean. Exercise Foundry's module management and serialization paths.
4. Open the settings window with both public opening methods. Toggle debug, close, reopen, and reload. Confirm persistence for that client, correct localization, and unchanged global hook debugging.
5. Call `Promise.all([api.open(), api.openSettings()])` and confirm a single application instance and no duplicate listeners.
6. Exercise `getStatus` against one user, the active GM, everyone, and others. Inspect each multi-user outcome. Check behavior with QUERY_USER allowed and denied, no active GM, a disconnected target, and a timeout.
7. For any new mutating action, verify that unauthorized callers are rejected before changes occur, including a payload containing a false caller id. Test its actual feature-specific ownership policy.
8. Change the ID in a test copy of the manifest, package metadata, constants and translation roots, rebuild, and verify translated keys, style scoping, template paths, API identity, and query names. Test translation/style changes in watch and hot mode.
9. Enable a Dynamic Token Ring on a test token and confirm that the ring replaces the module border and takes the module inner color, while a token without the ring keeps the drawn border. Check the ring color after hover, control and disposition changes, and confirm that the ring background is unchanged.
10. Hide a token with the HUD eye control and confirm that the border fades to half opacity together with the token, then reappears at full opacity when the token is shown again. Confirm that a player client draws no border for the hidden token.
11. Enable token-factions on the same world and confirm that the Border Control border covers the faction frame where the two overlap, that the token bars and nameplate stay above the border, and that hovering a token still brings the border above every child. Hover a token without controlling it and confirm that the core highlight raises the border above every child, then move the pointer away and confirm that the border returns below the bars and nameplate.
12. Enable **Permanent border** and confirm that every token shows its border without being controlled or hovered, that a hidden token keeps the border at the hidden token opacity, and that disabling the setting hides the borders again. Confirm that a secret token, a token with the border disabled and a token with a Dynamic Token Ring keep their own border rules.
13. If a feature adds a wrapper, test real libWrapper and each supported fallback scenario explicitly.
14. If using `.compat`, check the same proxy through both public paths, result-returning `getStatus` calls, current-GM selection, and broadcasts with a GM and player. Confirm that awaiting a broadcast does not await any recipient, that failed recipients reach the error reporter, and that canonical caller authorization also applies to self-targets. Follow the migration guide's [runtime checklist](socketlib-migration.md#runtime-validation).

Controlled Node tests do not establish real Foundry socket delivery, caller context, rendering, browser timeouts, multiplayer behavior, or runtime alias compatibility. Complete those checks on the installed package.
