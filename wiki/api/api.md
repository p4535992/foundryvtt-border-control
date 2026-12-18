# Module API

Macros and other modules can access the API at `game.modules.get(MODULE_ID).api` after Foundry's `init` hook. In a running world, try this in the browser console. The module identifier is `border-control`; use the ID from your manifest if you renamed the module.

```js
const api = game.modules.get("border-control").api;
await api.whenReady;
console.log(api.getStatus());
await api.openSettings();
```

## Editor support

From a checkout, run `npm ci` and `npm run types`. A JavaScript macro source at the checkout root can use the generated public interface through a JSDoc import.

```js
/** @param {typeof import("./.generated/types/src/scripts/api.js").moduleApi} api */
export async function inspectModule(api) {
    return (await api.whenReady).getStatus();
}
```

## Readiness and status

- `id`, `title`, and `version` identify the running module.
- `status` starts as `"initializing"` and becomes `"ready"` or `"failed"`. The boolean `ready` is true once initialization succeeds.
- `whenReady` resolves to the API instance on success. If initialization fails, it rejects with the same `Error` exposed by `error`. Before a failure, `error` is `null`.
- `getStatus()` returns a snapshot with `id`, `title`, `version`, `ready`, `status`, `socketActive`, and `socketProvider`. The provider is `"foundry"` while the service is active and `null` otherwise.
- `openSettings()` and its alias `open()` wait for readiness and return a promise for the rendered settings application.

An integration that starts before the module can register a listener for the module-specific ready hook. Foundry passes the initialized API to the callback.

```js
Hooks.once("border-control.ready", (api) => {
    console.log(api.getStatus());
});
```

## Remote calls

After `await api.whenReady`, use `api.socket` for named calls to other clients. The active service is also available at `game.modules.get(MODULE_ID).socket`. The built-in `getStatus` action returns the receiving client's status snapshot.

```js
const gmStatus = await api.socket.executeAsGM("getStatus", {}, { timeout: 5000 });
console.log(gmStatus);
```

- `executeAsGM(action, payload?, options?)` and `executeAsUser(action, userId, payload?, options?)` return a promise for one recipient's result. The GM call requires an active GM.
- `executeForUsers(action, userIds, payload?, options?)`, `executeForEveryone(action, payload?, options?)`, and `executeForOthers(action, payload?, options?)` return a promise for a map keyed by Foundry user, with a fulfilled or rejected result for each recipient.
- The payload defaults to `{}` and accepts a JSON object or array. Set `options.timeout` in milliseconds to limit how long the caller waits. Remote calls require Foundry's `QUERY_USER` permission and the action's authorization.

See the [runtime guide](../runtime.md) for action registration and authorization, and the [socketlib migration guide](../socketlib-migration.md) for the optional `api.socket.compat` interface.

## Border rendering

`api.border` exposes the `BorderFrame` class that draws the borders, and `api.refreshBorders()` redraws every token on the canvas with the current settings.

```js
const api = game.modules.get("border-control").api;
await api.whenReady;
api.refreshBorders();
console.log(api.border.dispositions);
```

- `api.border` returns the `BorderFrame` class. Its static methods `newBorder()` and `newBorderColor()` are registered on `Token.prototype._refreshBorder` as an override and on `Token.prototype._getBorderColor` as a wrapper; call them with the token as `this`. `newBorderColor(wrapped)` calls `wrapped` when the module does not draw the border.
- `api.border.isBorderActive(token)` reports whether the module draws the border of a token, and `api.border.selectBorderGraphic(token)` returns the `BorderControlGraphic` chosen from the settings and token flags.
- `api.border.refreshTokens()` and `api.refreshBorders()` redraw the borders of every canvas token. Both are safe when no canvas is active.
- `api.border.onInit()` reloads the disposition colors from the current settings. It runs during ready and is called again when a border is drawn before initialization finished.
- `api.border.retrieveListBorderControl(token)` returns the configured colors and the token flag overrides for one token.

The border overrides are registered during setup only when the **Enable Border Control** world setting is on. Changing that setting requires a reload.

## Documenting a derived module

Keep this page as the public API reference for your module. When you expose a method or remote action, document its name, arguments, result, readiness and permission requirements, and a working example.
