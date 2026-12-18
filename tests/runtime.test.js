/**
 * Exercise settings, hooks and client readiness.
 * @module
 */

import { HandlebarsHelpers } from "../src/scripts/handlebars-helpers.js";
import assert from "node:assert/strict";
import test from "node:test";
import { ModuleApi, moduleApi } from "../src/scripts/api.js";
import { BorderFrame } from "../src/scripts/border-control.js";
import { onInit } from "../src/scripts/hooks/init.js";
import { onSetup } from "../src/scripts/hooks/setup.js";
import { onReady } from "../src/scripts/hooks/ready.js";
import {
  BORDER_FLAGS,
  BORDER_SETTING_KEYS,
  MODULE_ID,
  MODULE_PATH,
  MODULE_TITLE,
  translationKey,
} from "../src/scripts/constants.js";
import { moduleSocket } from "../src/scripts/socket/module-socket.js";
import { getLibWrapper, LibWrapperFallback } from "../src/scripts/lib/libwrapper-shim.js";
import { configureLogging, reportError } from "../src/scripts/logger.js";

function createApiController(openApplication) {
  const api = new ModuleApi({ openApplication, socket: null });
  return {
    api,
    markReady: () => api._markReady(),
    fail: (error) => api._failInitialization(error),
  };
}

test("lifecycle exposes the public API and active socket after services are ready", async (t) => {
  const previousGame = globalThis.game;
  const previousConfig = globalThis.CONFIG;
  const previousFoundry = globalThis.foundry;
  const previousHooks = globalThis.Hooks;
  let phase = "init";
  const registered = [];
  const reads = [];
  const loadedTemplates = [];
  const emitted = [];
  const source = { socket: true, version: "14.0.0" };
  const installedModule = { ...source, toObject: () => ({ ...source }), toJSON: () => ({ ...source }) };
  const user = { id: "current-user", active: true, isGM: false, can: () => true };
  globalThis.game = {
    modules: new Map([[moduleApi.id, installedModule]]),
    user,
    users: new Map([[user.id, user]]),
    settings: {
      registerMenu(namespace, key) {
        assert.equal(phase, "init");
        assert.equal(namespace, MODULE_ID);
        assert.equal(key, "resetDefaults");
      },
      register(namespace, key) {
        assert.equal(phase, "init");
        registered.push({ namespace, key });
      },
      get(namespace, key) {
        if (phase === "init") throw new Error("Settings storage is unavailable during init.");
        reads.push({ namespace, key, phase });
        return false;
      },
    },
  };
  globalThis.CONFIG = { queries: {} };
  globalThis.foundry = {
    applications: {
      api: { DialogV2: class {} },
      handlebars: { loadTemplates: async (templates) => loadedTemplates.push(...templates) },
    },
  };
  const renderHooks = new Map();
  globalThis.Hooks = {
    on: (name, handler) => renderHooks.set(name, handler),
    callAll: (...args) => emitted.push(args),
  };
  t.after(() => {
    moduleSocket.dispose();
    if (previousGame === undefined) delete globalThis.game;
    else globalThis.game = previousGame;
    if (previousConfig === undefined) delete globalThis.CONFIG;
    else globalThis.CONFIG = previousConfig;
    if (previousFoundry === undefined) delete globalThis.foundry;
    else globalThis.foundry = previousFoundry;
    if (previousHooks === undefined) delete globalThis.Hooks;
    else globalThis.Hooks = previousHooks;
    configureLogging({ debug: false });
  });

  onInit();
  assert.equal(installedModule.api, moduleApi);
  assert.ok(installedModule.api instanceof ModuleApi);
  const registeredKeys = registered.map((entry) => entry.key);
  assert.ok(registeredKeys.includes("debug"));
  assert.ok(registeredKeys.includes("borderControlEnabled"));
  assert.equal(new Set(registeredKeys).size, registeredKeys.length);
  assert.equal(typeof renderHooks.get("renderSettingsConfig"), "function");
  assert.equal(typeof renderHooks.get("render"), "function");
  assert.deepEqual(reads, []);
  assert.equal(moduleApi.ready, false);
  assert.equal(moduleApi.socket.active, false);
  assert.equal(installedModule.socket, true);
  assert.equal(typeof globalThis.CONFIG.queries[`${MODULE_ID}.getStatus`], "function");

  phase = "setup";
  onSetup();
  assert.deepEqual(reads, [
    { namespace: moduleApi.id, key: "debug", phase: "setup" },
    { namespace: moduleApi.id, key: "borderControlEnabled", phase: "setup" },
  ]);

  phase = "ready";
  await onReady();
  assert.equal(await moduleApi.whenReady, moduleApi);
  assert.equal(installedModule.socket, moduleApi.socket);
  assert.equal(installedModule.socket.active, true);
  assert.equal(installedModule.socket.compat, moduleApi.socket.compat);
  assert.equal(installedModule.socket.compat.active, true);
  assert.equal(installedModule.toObject(true).socket, true);
  assert.deepEqual(loadedTemplates, [
    `${MODULE_PATH}/templates/module-settings.hbs`,
    `${MODULE_PATH}/templates/token-config.hbs`,
  ]);
  assert.deepEqual(emitted, [[`${MODULE_ID}.ready`, moduleApi]]);
  const status = await globalThis.CONFIG.queries[`${MODULE_ID}.getStatus`]({}, { user });
  assert.deepEqual(status, {
    id: MODULE_ID,
    title: MODULE_TITLE,
    version: "14.0.0",
    ready: true,
    status: "ready",
    socketActive: true,
    socketProvider: "foundry",
  });
  assert.deepEqual(await globalThis.CONFIG.queries[`${MODULE_ID}.compat-getStatus`]({ args: [] }, { user }), {
    result: [status],
  });
});

test("the public API waits for initialization and coalesces simultaneous opens", async () => {
  let openCount = 0;
  let completeOpen;
  let signalStarted;
  const started = new Promise((resolve) => {
    signalStarted = resolve;
  });
  const application = { id: "settings" };
  const controller = createApiController(() => {
    openCount += 1;
    signalStarted();
    return new Promise((resolve) => {
      completeOpen = resolve;
    });
  });

  const first = controller.api.open();
  const second = controller.api.openSettings();
  await Promise.resolve();
  assert.equal(openCount, 0);
  assert.equal(controller.api.ready, false);

  controller.markReady();
  controller.markReady();
  assert.equal(await controller.api.whenReady, controller.api);
  await started;
  assert.equal(openCount, 1);
  completeOpen(application);
  assert.deepEqual(await Promise.all([first, second]), [application, application]);
  assert.equal(controller.api.status, "ready");
});

test("error reporting preserves a startup failure even if UI services are unavailable", (t) => {
  const previousGame = globalThis.game;
  const previousUi = globalThis.ui;
  const previousError = console.error;
  const previousWarn = console.warn;
  const logged = [];
  globalThis.game = {
    i18n: {
      format() {
        throw new Error("Localization is unavailable.");
      },
    },
  };
  globalThis.ui = {
    notifications: {
      error() {
        throw new Error("Notifications are unavailable.");
      },
    },
  };
  console.error = (...values) => {
    logged.push(values);
  };
  console.warn = () => {};
  t.after(() => {
    if (previousGame === undefined) delete globalThis.game;
    else globalThis.game = previousGame;
    if (previousUi === undefined) delete globalThis.ui;
    else globalThis.ui = previousUi;
    console.error = previousError;
    console.warn = previousWarn;
  });

  const original = new Error("Registration failed.");
  assert.doesNotThrow(() => reportError("Initialization", original));
  assert.equal(logged[0].at(-1), original);
});

test("an initialization failure rejects waiting callers and cannot become ready", async () => {
  let opened = false;
  const controller = createApiController(() => {
    opened = true;
  });
  const expected = new Error("Template loading failed");
  const waitingOpen = assert.rejects(controller.api.open(), (error) => error === expected);
  const waitingReady = assert.rejects(controller.api.whenReady, (error) => error === expected);

  controller.fail(expected);
  controller.markReady();
  await Promise.all([waitingOpen, waitingReady]);
  assert.equal(controller.api.status, "failed");
  assert.equal(controller.api.error, expected);
  assert.equal(opened, false);
});

test("a window-opening failure can be retried without corrupting readiness", async () => {
  let attempts = 0;
  const application = { id: "recovered" };
  const controller = createApiController(() => {
    attempts += 1;
    if (attempts === 1) throw new Error("Rendering failed");
    return application;
  });
  controller.markReady();

  await assert.rejects(controller.api.open(), /Rendering failed/);
  assert.equal(await controller.api.open(), application);
  assert.equal(attempts, 2);
  assert.equal(controller.api.ready, true);
});

test("the public API reports the installed package version", (t) => {
  const previous = globalThis.game;
  const controller = createApiController(() => {});
  globalThis.game = {
    modules: new Map([[controller.api.id, { version: "2.3.4" }]]),
  };
  t.after(() => {
    if (previous === undefined) delete globalThis.game;
    else globalThis.game = previous;
  });
  assert.equal(controller.api.version, "2.3.4");
});

test("the settings application manages the real client debug setting", async (t) => {
  const previousGame = globalThis.game;
  const previousFoundry = globalThis.foundry;
  let debug = false;
  const writes = [];
  const renders = [];
  class ApplicationV2 {
    async _prepareContext() {
      return { inherited: true };
    }
    async render(options) {
      renders.push(options);
      return this;
    }
  }
  globalThis.foundry = {
    applications: { api: { ApplicationV2, HandlebarsApplicationMixin: (Base) => class extends Base {} } },
  };
  globalThis.game = {
    modules: new Map([[MODULE_ID, { version: "14.0.0", bugs: "https://github.com/example/renamed-module/issues" }]]),
    settings: {
      get(namespace, key) {
        assert.equal(namespace, MODULE_ID);
        assert.equal(key, "debug");
        return debug;
      },
      async set(namespace, key, value) {
        writes.push({ namespace, key, value });
        debug = value;
        return value;
      },
    },
  };
  t.after(() => {
    if (previousGame === undefined) delete globalThis.game;
    else globalThis.game = previousGame;
    if (previousFoundry === undefined) delete globalThis.foundry;
    else globalThis.foundry = previousFoundry;
  });

  const { ModuleSettingsApplication } = await import("../src/scripts/applications/module-settings.js");
  const application = new ModuleSettingsApplication();
  const context = await application._prepareContext({});
  assert.equal(context.inherited, true);
  assert.equal(context.moduleTitle, MODULE_TITLE);
  assert.equal(context.enabled, false);
  assert.equal(context.issueTrackerUrl, "https://github.com/example/renamed-module/issues");
  assert.equal(context.labels.reportIssue, translationKey("Settings.ReportIssue"));
  assert.equal(context.labels.toggle, translationKey("Application.EnableDebug"));
  assert.equal(ModuleSettingsApplication.DEFAULT_OPTIONS.id, `${MODULE_ID}-settings`);
  assert.equal(ModuleSettingsApplication.PARTS.content.template, `${MODULE_PATH}/templates/module-settings.hbs`);

  let prevented = false;
  const button = { disabled: false };
  await ModuleSettingsApplication.toggleDebug.call(application, { preventDefault: () => (prevented = true) }, button);
  assert.equal(prevented, true);
  assert.equal(button.disabled, false);
  assert.deepEqual(writes, [{ namespace: MODULE_ID, key: "debug", value: true }]);
  assert.deepEqual(renders, [{ force: false }]);
  const refreshed = await application._prepareContext({});
  for (const bugs of [undefined, "invalid", "javascript:void(0)"]) {
    globalThis.game.modules.get(MODULE_ID).bugs = bugs;
    assert.equal((await application._prepareContext({})).issueTrackerUrl, null);
  }
  assert.equal(refreshed.enabled, true);
  assert.equal(refreshed.labels.toggle, translationKey("Application.DisableDebug"));
});

test("the fallback preserves method context, arguments, return values, and an inherited method", (t) => {
  const prototype = {
    multiply(value) {
      return this.factor * value;
    },
  };
  const target = Object.assign(Object.create(prototype), { factor: 3 });
  globalThis.__moduleTemplateTest = target;
  t.after(() => {
    delete globalThis.__moduleTemplateTest;
  });

  LibWrapperFallback.register(
    "test",
    "__moduleTemplateTest.multiply",
    function (wrapped, value) {
      assert.equal(this, target);
      return wrapped(value + 1) + 2;
    },
    "WRAPPER",
  );

  assert.equal(target.multiply(2), 11);
  assert.equal(prototype.multiply.call({ factor: 2 }, 2), 4);
});

test("the fallback handles a quoted getter and setter without altering the other accessor", (t) => {
  const target = {
    value: 2,
    get ["sample.value"]() {
      return this.value;
    },
    set ["sample.value"](value) {
      this.value = value;
    },
  };
  globalThis.__moduleTemplateTest = target;
  t.after(() => {
    delete globalThis.__moduleTemplateTest;
  });

  LibWrapperFallback.register(
    "test",
    "__moduleTemplateTest['sample.value']",
    function (wrapped) {
      return wrapped() * 2;
    },
    "WRAPPER",
  );
  LibWrapperFallback.register(
    "test",
    '__moduleTemplateTest["sample.value"]#set',
    function (wrapped, value) {
      return wrapped(value + 1);
    },
    "WRAPPER",
  );

  target["sample.value"] = 4;
  assert.equal(target.value, 5);
  assert.equal(target["sample.value"], 10);
  assert.throws(() => LibWrapperFallback.register("test", "__moduleTemplateTest.missing", () => {}), /missing/);
});

test("real libWrapper is preferred without creating a fallback registration", (t) => {
  const previous = globalThis.libWrapper;
  const real = { is_fallback: false, register() {} };
  globalThis.libWrapper = real;
  t.after(() => {
    if (previous === undefined) delete globalThis.libWrapper;
    else globalThis.libWrapper = previous;
  });

  assert.equal(getLibWrapper(), real);
  delete globalThis.libWrapper;
  assert.equal(getLibWrapper(), LibWrapperFallback);
});

test("template helpers use the module namespace and preserve existing registrations", (t) => {
  const original = globalThis.Handlebars;
  t.after(() => {
    if (original === undefined) delete globalThis.Handlebars;
    else globalThis.Handlebars = original;
  });
  const core = (text) => text;
  const registry = { localize: core };
  globalThis.Handlebars = { helpers: registry, registerHelper: (helpers) => Object.assign(registry, helpers) };
  HandlebarsHelpers.register();
  assert.deepEqual(registry, { localize: core });

  class CustomHelpers extends HandlebarsHelpers {
    static helpers = { localize: (text) => text.toUpperCase() };
  }
  CustomHelpers.register();
  CustomHelpers.register();
  const key = `${MODULE_ID}-localize`;
  assert.equal(registry[key]("hello"), "HELLO");
  assert.equal(registry.localize, core);

  class ConflictingHelpers extends HandlebarsHelpers {
    static helpers = { fresh: core, localize: core };
  }
  assert.throws(() => ConflictingHelpers.register(), /already registered/);
  assert.equal(registry[key], CustomHelpers.helpers.localize);
  assert.equal(Object.hasOwn(registry, `${MODULE_ID}-fresh`), false);
});

const BORDER_SETTING_DEFAULTS = {
  [BORDER_SETTING_KEYS.enabled]: true,
  [BORDER_SETTING_KEYS.removeBorders]: "0",
  [BORDER_SETTING_KEYS.permanentBorder]: false,
  [BORDER_SETTING_KEYS.borderWidth]: 4,
  [BORDER_SETTING_KEYS.borderGridScale]: false,
  [BORDER_SETTING_KEYS.borderOffset]: 0,
  [BORDER_SETTING_KEYS.circleBorders]: false,
  [BORDER_SETTING_KEYS.zoomScaling]: false,
  [BORDER_SETTING_KEYS.scaleBorder]: false,
  [BORDER_SETTING_KEYS.hiddenTokenAlpha]: 0.5,
  [BORDER_SETTING_KEYS.colorFrom]: "token-disposition",
  [BORDER_SETTING_KEYS.controlledColor]: "#112233",
  [BORDER_SETTING_KEYS.controlledColorEx]: "#445566",
  [BORDER_SETTING_KEYS.hostileColor]: "#aa0000",
  [BORDER_SETTING_KEYS.hostileColorEx]: "#bb0000",
  [BORDER_SETTING_KEYS.friendlyColor]: "#00aa00",
  [BORDER_SETTING_KEYS.friendlyColorEx]: "#00bb00",
  [BORDER_SETTING_KEYS.neutralColor]: "#f1d836",
  [BORDER_SETTING_KEYS.neutralColorEx]: "#c0c000",
  [BORDER_SETTING_KEYS.partyColor]: "#33bc4e",
  [BORDER_SETTING_KEYS.partyColorEx]: "#22aa33",
  [BORDER_SETTING_KEYS.secretColor]: "#ff00ff",
  [BORDER_SETTING_KEYS.secretColorEx]: "#aa00aa",
  [BORDER_SETTING_KEYS.actorFolderColorEx]: "#123456",
  [BORDER_SETTING_KEYS.customDispositionColorEx]: "#654321",
};

function withBorderEnvironment(t, overrides = {}) {
  const previousGame = globalThis.game;
  const previousConfig = globalThis.CONFIG;
  const previousConst = globalThis.CONST;
  const settings = { ...BORDER_SETTING_DEFAULTS, ...overrides };
  globalThis.game = {
    user: { isGM: true },
    settings: {
      get(namespace, key) {
        assert.equal(namespace, MODULE_ID);
        return settings[key];
      },
    },
  };
  globalThis.CONFIG = { Canvas: { objectBorderThickness: 4, dispositionColors: {} } };
  globalThis.CONST = { TOKEN_DISPOSITIONS: { HOSTILE: -1, NEUTRAL: 0, FRIENDLY: 1, SECRET: -2 } };
  BorderFrame.defaultColors = null;
  t.after(() => {
    BorderFrame.defaultColors = null;
    if (previousGame === undefined) delete globalThis.game;
    else globalThis.game = previousGame;
    if (previousConfig === undefined) delete globalThis.CONFIG;
    else globalThis.CONFIG = previousConfig;
    if (previousConst === undefined) delete globalThis.CONST;
    else globalThis.CONST = previousConst;
  });
  return settings;
}

function createBorderToken({ shape, flags = {}, hidden = false, ...overrides } = {}) {
  const calls = [];
  const border = {
    zIndex: -1,
    position: { set: (x, y) => calls.push({ call: "position", args: [x, y] }) },
    clear: () => calls.push({ call: "clear" }),
    lineStyle: (style) => {
      calls.push({ call: "lineStyle", style });
      return border;
    },
  };
  for (const name of ["drawCircle", "drawEllipse", "drawPolygon", "drawRoundedRect"]) {
    border[name] = (...args) => {
      calls.push({ call: name, args });
      return border;
    };
  }
  const token = {
    border,
    calls,
    document: {
      x: 100,
      y: 200,
      width: 1,
      height: 1,
      disposition: 0,
      hidden,
      texture: { scaleX: 1, scaleY: 1 },
      getFlag: (scope, key) => (scope === MODULE_ID ? flags[key] : undefined),
    },
    w: 100,
    h: 100,
    center: { x: 150, y: 250 },
    visible: true,
    controlled: false,
    isOwner: true,
    hover: false,
    layer: { highlightObjects: false },
    ...overrides,
  };
  if (shape !== undefined) token.shape = shape;
  return token;
}

test("the border follows the core token shape without reading the core border color", (t) => {
  withBorderEnvironment(t);
  const token = createBorderToken({ shape: { x: 50, y: 50, radius: 50 } });
  token._getBorderColor = () => {
    throw new Error("The border must not read the core border color.");
  };

  BorderFrame.newBorder.call(token);

  assert.deepEqual(
    token.calls.filter((entry) => entry.call === "drawCircle"),
    [
      { call: "drawCircle", args: [50, 50, 54] },
      { call: "drawCircle", args: [50, 50, 54] },
    ],
  );
  assert.deepEqual(
    token.calls.filter((entry) => entry.call === "lineStyle").map((entry) => entry.style),
    [
      { width: 4, color: 0xc0c000, alignment: 0.75, join: "round" },
      { width: 2, color: 0xf1d836, alignment: 1, join: "round" },
    ],
  );
});

test("the border converts ellipse, polygon, centered and rectangular core shapes", (t) => {
  withBorderEnvironment(t);

  const ellipseToken = createBorderToken({ shape: { x: 50, y: 50, halfWidth: 50, halfHeight: 30 } });
  BorderFrame.newBorder.call(ellipseToken);
  assert.deepEqual(
    ellipseToken.calls.find((entry) => entry.call === "drawEllipse"),
    { call: "drawEllipse", args: [50, 50, 54, 34] },
  );

  const polygonToken = createBorderToken({ shape: { points: [0, 0, 100, 0, 100, 100, 0, 100] } });
  BorderFrame.newBorder.call(polygonToken);
  assert.deepEqual(
    polygonToken.calls.find((entry) => entry.call === "drawPolygon"),
    {
      call: "drawPolygon",
      args: [
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 100 },
          { x: 0, y: 100 },
        ],
      ],
    },
  );

  const centeredToken = createBorderToken({ shape: { x: 0, y: 0, radius: 50 } });
  BorderFrame.newBorder.call(centeredToken);
  assert.deepEqual(
    centeredToken.calls.find((entry) => entry.call === "drawCircle"),
    {
      call: "drawCircle",
      args: [50, 50, 54],
    },
  );

  const rectToken = createBorderToken({ shape: { x: 0, y: 0, width: 100, height: 100 } });
  BorderFrame.newBorder.call(rectToken);
  assert.deepEqual(
    rectToken.calls.find((entry) => entry.call === "drawRoundedRect"),
    {
      call: "drawRoundedRect",
      args: [0, 0, 100, 100, 3],
    },
  );
});

test("the border offset expands the core shape and the fallback keeps a rounded rectangle", (t) => {
  withBorderEnvironment(t, { [BORDER_SETTING_KEYS.borderOffset]: 5 });

  const offsetToken = createBorderToken({ shape: { x: 0, y: 0, width: 100, height: 100 } });
  BorderFrame.newBorder.call(offsetToken);
  assert.deepEqual(
    offsetToken.calls.find((entry) => entry.call === "drawRoundedRect"),
    {
      call: "drawRoundedRect",
      args: [-5, -5, 110, 110, 3],
    },
  );

  const fallbackToken = createBorderToken();
  BorderFrame.newBorder.call(fallbackToken);
  assert.deepEqual(
    fallbackToken.calls.find((entry) => entry.call === "drawRoundedRect"),
    {
      call: "drawRoundedRect",
      args: [0, 0, 100, 100, 3],
    },
  );
});

test("the border color wrapper returns the module color and delegates when the border is inactive", (t) => {
  withBorderEnvironment(t);
  const wrapped = () => 0xabcdef;

  assert.equal(BorderFrame.newBorderColor.call(createBorderToken(), wrapped), 0xf1d836);
  assert.equal(BorderFrame.newBorderColor.call(createBorderToken({ controlled: true }), wrapped), 0x112233);
  assert.equal(
    BorderFrame.newBorderColor.call(createBorderToken({ flags: { [BORDER_FLAGS.DISABLE]: true } }), wrapped),
    0xabcdef,
  );
  assert.equal(BorderFrame.newBorderColor.call(createBorderToken(), undefined), 0xf1d836);
});

test("a hidden token keeps the border at half opacity", (t) => {
  withBorderEnvironment(t);

  const hiddenToken = createBorderToken({ hidden: true });
  BorderFrame.newBorder.call(hiddenToken);
  assert.equal(hiddenToken.border.alpha, 0.5);
  assert.ok(hiddenToken.calls.some((entry) => entry.call === "lineStyle"));

  const visibleToken = createBorderToken();
  BorderFrame.newBorder.call(visibleToken);
  assert.equal(visibleToken.border.alpha, 1);

  const hiddenRingToken = createBorderToken({ hidden: true, hasDynamicRing: true });
  BorderFrame.newBorder.call(hiddenRingToken);
  assert.equal(hiddenRingToken.border.alpha, 0.5);
  assert.deepEqual(hiddenRingToken.calls, [{ call: "clear" }, { call: "position", args: [0, 0] }]);
});

test("the hidden token border opacity follows the setting and stays within 0 and 1", (t) => {
  const settings = withBorderEnvironment(t, { [BORDER_SETTING_KEYS.hiddenTokenAlpha]: 0.25 });
  const faded = createBorderToken({ hidden: true });
  BorderFrame.newBorder.call(faded);
  assert.equal(faded.border.alpha, 0.25);

  settings[BORDER_SETTING_KEYS.hiddenTokenAlpha] = 3;
  const clampedHigh = createBorderToken({ hidden: true });
  BorderFrame.newBorder.call(clampedHigh);
  assert.equal(clampedHigh.border.alpha, 1);

  settings[BORDER_SETTING_KEYS.hiddenTokenAlpha] = -1;
  const clampedLow = createBorderToken({ hidden: true });
  BorderFrame.newBorder.call(clampedLow);
  assert.equal(clampedLow.border.alpha, 0);

  settings[BORDER_SETTING_KEYS.hiddenTokenAlpha] = undefined;
  const fallback = createBorderToken({ hidden: true });
  BorderFrame.newBorder.call(fallback);
  assert.equal(fallback.border.alpha, 0.5);

  const visible = createBorderToken();
  BorderFrame.newBorder.call(visible);
  assert.equal(visible.border.alpha, 1);
});

test("the border is stacked above the sibling border containers and keeps the hover highlight", (t) => {
  withBorderEnvironment(t);

  const token = createBorderToken();
  BorderFrame.newBorder.call(token);
  assert.equal(token.border.zIndex, 0);

  const hovered = createBorderToken();
  hovered.border.zIndex = Infinity;
  BorderFrame.newBorder.call(hovered);
  assert.equal(hovered.border.zIndex, Infinity);

  const refreshed = createBorderToken();
  let calls = 0;
  BorderFrame.newBorderState.call(refreshed, () => {
    calls++;
    refreshed.border.zIndex = -1;
  });
  assert.equal(calls, 1);
  assert.equal(refreshed.border.zIndex, 0);

  const highlighted = createBorderToken();
  BorderFrame.newBorderState.call(highlighted, () => {
    highlighted.border.zIndex = Infinity;
  });
  assert.equal(highlighted.border.zIndex, Infinity);

  const sorted = createBorderToken();
  const faction = { name: "token-factions" };
  const bars = { name: "bars" };
  const nameplate = { name: "nameplate" };
  sorted.children = [faction, bars, nameplate, sorted.border];
  sorted.bars = bars;
  sorted.nameplate = nameplate;
  sorted.setChildIndex = (child, index) => {
    sorted.children.splice(sorted.children.indexOf(child), 1);
    sorted.children.splice(index, 0, child);
  };
  BorderFrame.newBorderState.call(sorted, () => {
    sorted.border.zIndex = -1;
  });
  assert.equal(sorted.border.zIndex, 0);
  assert.deepEqual(sorted.children, [faction, sorted.border, bars, nameplate]);

  BorderFrame.newBorderState.call(sorted, () => {
    sorted.border.zIndex = -1;
  });
  assert.deepEqual(sorted.children, [faction, sorted.border, bars, nameplate]);

  assert.doesNotThrow(() => BorderFrame.newBorderState.call({}, undefined));
});

test("the permanent border shows the border of every token as if it were hovered", (t) => {
  const settings = withBorderEnvironment(t, { [BORDER_SETTING_KEYS.permanentBorder]: true });

  const idle = createBorderToken();
  idle.border.visible = false;
  BorderFrame.newBorderState.call(idle, () => {
    idle.border.visible = false;
    idle.border.zIndex = -1;
  });
  assert.equal(idle.border.visible, true);
  assert.equal(idle.border.zIndex, 0);

  const hiddenToken = createBorderToken({ hidden: true });
  BorderFrame.newBorder.call(hiddenToken);
  BorderFrame.newBorderState.call(hiddenToken, () => {
    hiddenToken.border.visible = false;
  });
  assert.equal(hiddenToken.border.visible, true);
  assert.equal(hiddenToken.border.alpha, 0.5);

  const secret = createBorderToken();
  secret.document.isSecret = true;
  secret.border.visible = false;
  BorderFrame.newBorderState.call(secret, () => {
    secret.border.visible = false;
  });
  assert.equal(secret.border.visible, false);

  const disabled = createBorderToken({ flags: { [BORDER_FLAGS.DISABLE]: true } });
  disabled.border.visible = false;
  BorderFrame.newBorderState.call(disabled, () => {
    disabled.border.visible = false;
  });
  assert.equal(disabled.border.visible, false);

  const ringToken = createBorderToken({ hasDynamicRing: true });
  ringToken.border.visible = false;
  BorderFrame.newBorderState.call(ringToken, () => {
    ringToken.border.visible = false;
  });
  assert.equal(ringToken.border.visible, false);

  settings[BORDER_SETTING_KEYS.permanentBorder] = false;
  const off = createBorderToken();
  off.border.visible = false;
  BorderFrame.newBorderState.call(off, () => {
    off.border.visible = false;
  });
  assert.equal(off.border.visible, false);
});

test("a setting change redraws the borders and refreshes the token state", (t) => {
  withBorderEnvironment(t);
  const previousCanvas = globalThis.canvas;
  const flags = [];
  const token = createBorderToken();
  token.renderFlags = { set: (value) => flags.push(value) };
  globalThis.canvas = { tokens: { placeables: [token] } };
  t.after(() => {
    if (previousCanvas === undefined) delete globalThis.canvas;
    else globalThis.canvas = previousCanvas;
  });

  BorderFrame.refreshTokens();

  assert.ok(token.calls.some((entry) => entry.call === "clear"));
  assert.deepEqual(flags, [{ refreshState: true }]);
});

test("the public API reads and writes every module setting", async (t) => {
  const previousGame = globalThis.game;
  const values = new Map([
    [BORDER_SETTING_KEYS.borderWidth, 4],
    [BORDER_SETTING_KEYS.hiddenTokenAlpha, 0.5],
    ["debug", false],
  ]);
  const writes = [];
  globalThis.game = {
    settings: {
      get(namespace, key) {
        assert.equal(namespace, MODULE_ID);
        return values.get(key);
      },
      async set(namespace, key, value) {
        assert.equal(namespace, MODULE_ID);
        writes.push([key, value]);
        values.set(key, value);
      },
    },
  };
  t.after(() => {
    if (previousGame === undefined) delete globalThis.game;
    else globalThis.game = previousGame;
  });

  const { api, markReady } = createApiController();
  const all = api.getSettings();
  assert.equal(all[BORDER_SETTING_KEYS.borderWidth], 4);
  assert.equal(all[BORDER_SETTING_KEYS.hiddenTokenAlpha], 0.5);
  assert.equal(all.debug, false);
  assert.equal(all[BORDER_SETTING_KEYS.hostileColor], undefined);
  assert.equal(api.getSetting(BORDER_SETTING_KEYS.hiddenTokenAlpha), 0.5);
  assert.throws(() => api.getSetting("missing"), /Unknown Border Control setting/u);
  await assert.rejects(api.setSetting("missing", 1), /Unknown Border Control setting/u);
  await assert.rejects(
    api.setSettings({ [BORDER_SETTING_KEYS.borderWidth]: 9, missing: 1 }),
    /Unknown Border Control setting/u,
  );
  await assert.rejects(api.setSettings(null), /must be an object/u);
  assert.deepEqual(writes, []);

  markReady();
  assert.equal(await api.setSetting(BORDER_SETTING_KEYS.hiddenTokenAlpha, 0.25), 0.25);
  assert.deepEqual(await api.setSettings({ [BORDER_SETTING_KEYS.borderWidth]: 6, debug: true }), {
    [BORDER_SETTING_KEYS.borderWidth]: 6,
    debug: true,
  });
  assert.deepEqual(writes, [
    [BORDER_SETTING_KEYS.hiddenTokenAlpha, 0.25],
    [BORDER_SETTING_KEYS.borderWidth, 6],
    ["debug", true],
  ]);
  assert.equal(api.getSettings()[BORDER_SETTING_KEYS.borderWidth], 6);
});

test("the public API reads and writes the border flags of a token", async (t) => {
  const previousCanvas = globalThis.canvas;
  const previousFoundry = globalThis.foundry;
  class ForcedDeletion {}
  globalThis.foundry = { ...(previousFoundry ?? {}), data: { operators: { ForcedDeletion } } };
  const flags = { [BORDER_FLAGS.DISABLE]: true };
  const updates = [];
  let refreshes = 0;
  const tokenDocument = {
    id: "token-1",
    getFlag: (scope, key) => (scope === MODULE_ID ? flags[key] : undefined),
    update: async (data) => {
      updates.push(data);
    },
  };
  const token = { document: tokenDocument, refresh: () => refreshes++ };
  globalThis.canvas = { tokens: { get: (id) => (id === "token-1" ? token : undefined) } };
  t.after(() => {
    if (previousCanvas === undefined) delete globalThis.canvas;
    else globalThis.canvas = previousCanvas;
    if (previousFoundry === undefined) delete globalThis.foundry;
    else globalThis.foundry = previousFoundry;
  });

  const { api, markReady } = createApiController();
  markReady();
  assert.deepEqual(api.getTokenFlags(token), { [BORDER_FLAGS.DISABLE]: true });
  assert.deepEqual(api.getTokenFlags(tokenDocument), { [BORDER_FLAGS.DISABLE]: true });
  assert.throws(() => api.getTokenFlags(null), /must be a Token/u);

  await api.setTokenFlags(token, {
    [BORDER_FLAGS.CUSTOM_COLOR_INT]: "#112233",
    [BORDER_FLAGS.DISABLE]: null,
  });
  assert.deepEqual(updates, [
    {
      [`flags.${MODULE_ID}.${BORDER_FLAGS.CUSTOM_COLOR_INT}`]: "#112233",
      [`flags.${MODULE_ID}.${BORDER_FLAGS.DISABLE}`]: new ForcedDeletion(),
    },
  ]);
  assert.equal(refreshes, 1);

  await assert.rejects(api.setTokenFlags(token, { missing: true }), /Unknown Border Control token flag/u);
  await assert.rejects(api.setTokenFlags(token, null), /must be an object/u);
  await api.setTokenFlags(tokenDocument, {});
  assert.equal(updates.length, 1);
});

test("the updateToken hook redraws the border when the hidden state or the flags change", (t) => {
  withBorderEnvironment(t);
  const previousCanvas = globalThis.canvas;
  const token = createBorderToken({ hidden: true });
  globalThis.canvas = { tokens: { get: () => token } };
  t.after(() => {
    if (previousCanvas === undefined) delete globalThis.canvas;
    else globalThis.canvas = previousCanvas;
  });

  BorderFrame.onTokenUpdated({ id: "token-1" }, { x: 5 });
  assert.deepEqual(token.calls, []);

  BorderFrame.onTokenUpdated({ id: "token-1" }, { hidden: true });
  assert.equal(token.border.alpha, 0.5);
  assert.ok(token.calls.some((entry) => entry.call === "lineStyle"));

  token.calls.length = 0;
  BorderFrame.onTokenUpdated({ id: "token-1" }, { flags: { [MODULE_ID]: { [BORDER_FLAGS.DISABLE]: true } } });
  assert.ok(token.calls.some((entry) => entry.call === "clear"));
});

test("a dynamic ring token skips the module border and receives the module ring color", (t) => {
  withBorderEnvironment(t);
  const previousFoundry = globalThis.foundry;
  class Color {
    constructor(value) {
      this.value = value;
    }

    static from(value) {
      return new Color(value);
    }
  }
  globalThis.foundry = { ...(previousFoundry ?? {}), utils: { ...(previousFoundry?.utils ?? {}), Color } };
  t.after(() => {
    if (previousFoundry === undefined) delete globalThis.foundry;
    else globalThis.foundry = previousFoundry;
  });

  const ringToken = createBorderToken({ hasDynamicRing: true });
  BorderFrame.newBorder.call(ringToken);
  assert.deepEqual(ringToken.calls, [{ call: "clear" }, { call: "position", args: [0, 0] }]);

  const colors = BorderFrame.newRingColors.call(ringToken, () => ({ background: "core-background" }));
  assert.equal(colors.background, "core-background");
  assert.ok(colors.ring instanceof Color);
  assert.equal(colors.ring.value, 0xf1d836);
  assert.deepEqual(BorderFrame.newRingColors.call(ringToken, undefined), { ring: colors.ring });

  const plainToken = createBorderToken();
  assert.deepEqual(
    BorderFrame.newRingColors.call(plainToken, () => ({ ring: "core-ring" })),
    { ring: "core-ring" },
  );
  assert.deepEqual(
    BorderFrame.newRingColors.call(
      createBorderToken({ hasDynamicRing: true, flags: { [BORDER_FLAGS.DISABLE]: true } }),
    ),
    {},
  );
});

test("a system ring color override still receives the module color", (t) => {
  withBorderEnvironment(t);
  const previousFoundry = globalThis.foundry;
  class Color {
    constructor(value) {
      this.value = value;
    }

    static from(value) {
      return new Color(value);
    }
  }
  globalThis.foundry = { ...(previousFoundry ?? {}), utils: { ...(previousFoundry?.utils ?? {}), Color } };
  t.after(() => {
    if (previousFoundry === undefined) delete globalThis.foundry;
    else globalThis.foundry = previousFoundry;
  });

  let configured = 0;
  const token = createBorderToken({ hasDynamicRing: true });
  token.ring = { configureVisuals: () => configured++ };
  token.getRingColors = () => ({ background: "core-background" });

  BorderFrame.newBorder.call(token);
  assert.equal(configured, 1);
  const colors = token.getRingColors();
  assert.equal(colors.background, "core-background");
  assert.ok(colors.ring instanceof Color);
  assert.equal(colors.ring.value, 0xf1d836);

  BorderFrame.newBorder.call(token);
  assert.equal(configured, 1);
  assert.ok(token.getRingColors().ring instanceof Color);
});

test("the fallback wrapper keeps the core border color in the chain", (t) => {
  withBorderEnvironment(t);
  const previousToken = globalThis.Token;
  class Token {
    _getBorderColor() {
      return 0x123456;
    }
  }
  globalThis.Token = Token;
  t.after(() => {
    if (previousToken === undefined) delete globalThis.Token;
    else globalThis.Token = previousToken;
  });

  LibWrapperFallback.register(MODULE_ID, "Token.prototype._getBorderColor", BorderFrame.newBorderColor, "WRAPPER");

  const active = new Token();
  active.document = { getFlag: () => undefined };
  active.isOwner = true;
  active.controlled = false;
  active.hover = false;
  active.layer = { highlightObjects: false };
  assert.equal(active._getBorderColor(), 0xf1d836);

  const disabled = new Token();
  disabled.document = { getFlag: (scope, key) => key === BORDER_FLAGS.DISABLE };
  disabled.isOwner = true;
  disabled.controlled = false;
  disabled.hover = false;
  disabled.layer = { highlightObjects: false };
  assert.equal(disabled._getBorderColor(), 0x123456);
});
