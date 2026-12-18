/**
 * Expose the client API and track its initialization.
 * @module
 */

/** @import { LifecycleStatus, ModuleSettings, ModuleStatus, SettingsView, TokenBorderFlags, TokenDocumentView, TokenPlaceable } from "./types.js" */

import { BorderFrame } from "./border-control.js";
import { BORDER_FLAGS, BORDER_SETTING_KEYS, getModuleVersion, MODULE_ID, MODULE_TITLE } from "./constants.js";
import { SETTING_KEYS } from "./settings.js";
import { moduleSocket } from "./socket/module-socket.js";

/** Setting keys that the public API can read and write. */
const API_SETTING_KEYS = Object.freeze([...Object.values(BORDER_SETTING_KEYS), ...Object.values(SETTING_KEYS)]);

/** Token flag keys that the public API can read and write. */
const API_TOKEN_FLAG_KEYS = Object.freeze(Object.values(BORDER_FLAGS));

/**
 * Reject a setting key that this module does not register.
 * @param {string} key - Setting key supplied by the caller.
 * @returns {void}
 */
function assertSettingKey(key) {
  if (API_SETTING_KEYS.includes(key)) return;
  throw new TypeError(`Unknown Border Control setting "${key}". Valid keys: ${API_SETTING_KEYS.join(", ")}.`);
}

/**
 * Reject a token flag key that this module does not own.
 * @param {string} key - Token flag key supplied by the caller.
 * @returns {void}
 */
function assertTokenFlagKey(key) {
  if (API_TOKEN_FLAG_KEYS.includes(key)) return;
  throw new TypeError(`Unknown Border Control token flag "${key}". Valid flags: ${API_TOKEN_FLAG_KEYS.join(", ")}.`);
}

/**
 * Resolve the token document targeted by a token flag call.
 * @param {TokenPlaceable | TokenDocumentView | null | undefined} token - Token placeable or token document.
 * @returns {TokenDocumentView} Token document that owns the border flags.
 */
function resolveTokenDocument(token) {
  const tokenDocument = token?.document ?? token;
  if (typeof tokenDocument?.getFlag !== "function" || typeof tokenDocument?.update !== "function") {
    throw new TypeError("The token argument must be a Token placeable or a TokenDocument.");
  }
  return tokenDocument;
}

/**
 * Expose module readiness, configuration and the query service.
 */
export class ModuleApi {
  #status = "initializing";
  #error = null;
  #whenReady;
  #resolveReady;
  #rejectReady;
  #opening = null;
  #openApplication;
  #socket;

  /**
   * Create the lifecycle controller and its readiness promise.
   * @param {{openApplication?: () => Promise<SettingsView>, socket?: typeof moduleSocket}} [options]
   */
  constructor({ openApplication = openModuleSettings, socket = moduleSocket } = {}) {
    this.#openApplication = openApplication;
    this.#socket = socket;
    this.#whenReady = new Promise((resolve, reject) => {
      this.#resolveReady = resolve;
      this.#rejectReady = reject;
    });
    // Startup reports failures even when no external consumer is waiting yet.
    void this.#whenReady.catch(() => {});
  }

  /**
   * Foundry package identifier.
   * @returns {string}
   */
  get id() {
    return MODULE_ID;
  }

  /**
   * Display title of the installed module.
   * @returns {string}
   */
  get title() {
    return MODULE_TITLE;
  }

  /**
   * Installed manifest version.
   * @returns {string}
   */
  get version() {
    return getModuleVersion();
  }

  /**
   * Whether initialization completed successfully.
   * @returns {boolean}
   */
  get ready() {
    return this.#status === "ready";
  }

  /**
   * Current lifecycle state.
   * @returns {LifecycleStatus}
   */
  get status() {
    return this.#status;
  }

  /**
   * Startup error recorded when initialization failed.
   * @returns {Error | null}
   */
  get error() {
    return this.#error;
  }

  /**
   * Wait for this API instance, or reject with its startup error.
   * @returns {Promise<this>}
   */
  get whenReady() {
    return this.#whenReady;
  }

  /**
   * The shared native Foundry query service.
   * @returns {typeof moduleSocket}
   */
  get socket() {
    return this.#socket;
  }

  /**
   * The token border renderer controlled by this module.
   * @returns {typeof BorderFrame}
   */
  get border() {
    return BorderFrame;
  }

  /**
   * Redraw the border of every token on the canvas.
   * @returns {void}
   */
  refreshBorders() {
    BorderFrame.refreshTokens();
  }

  /**
   * Read every setting registered by this module.
   * @returns {ModuleSettings} Current values keyed by setting key.
   */
  getSettings() {
    const settings = {};
    for (const key of API_SETTING_KEYS) settings[key] = globalThis.game?.settings?.get?.(MODULE_ID, key);
    return settings;
  }

  /**
   * Read one setting registered by this module.
   * @param {string} key - Setting key, for example `borderWidth`.
   * @returns {unknown} Current value.
   */
  getSetting(key) {
    assertSettingKey(key);
    return globalThis.game?.settings?.get?.(MODULE_ID, key);
  }

  /**
   * Write one setting registered by this module. The registered change handlers redraw the borders.
   * @param {string} key - Setting key, for example `hiddenTokenAlpha`.
   * @param {unknown} value - New value accepted by the setting.
   * @returns {Promise<unknown>} Value stored after the write.
   */
  async setSetting(key, value) {
    assertSettingKey(key);
    await this.#whenReady;
    await globalThis.game.settings.set(MODULE_ID, key, value);
    return globalThis.game.settings.get(MODULE_ID, key);
  }

  /**
   * Write several settings, validating every key first so an unknown key writes nothing.
   * @param {ModuleSettings} values - Values keyed by setting key.
   * @returns {Promise<ModuleSettings>} Values stored after the writes.
   */
  async setSettings(values) {
    if (!values || typeof values !== "object") {
      throw new TypeError("The settings must be an object keyed by setting key.");
    }
    const entries = Object.entries(values);
    for (const [key] of entries) assertSettingKey(key);
    await this.#whenReady;
    const applied = {};
    for (const [key, value] of entries) {
      await globalThis.game.settings.set(MODULE_ID, key, value);
      applied[key] = globalThis.game.settings.get(MODULE_ID, key);
    }
    return applied;
  }

  /**
   * Read the border flags stored on a token document.
   * @param {TokenPlaceable | TokenDocumentView} token - Token placeable or token document.
   * @returns {TokenBorderFlags} Flags that are set, keyed by flag key.
   */
  getTokenFlags(token) {
    const tokenDocument = resolveTokenDocument(token);
    const flags = {};
    for (const key of API_TOKEN_FLAG_KEYS) {
      const value = tokenDocument.getFlag(MODULE_ID, key);
      if (value !== undefined) flags[key] = value;
    }
    return flags;
  }

  /**
   * Write border flags on a token document and redraw its border. A `null` value removes the flag.
   * @param {TokenPlaceable | TokenDocumentView} token - Token placeable or token document.
   * @param {TokenBorderFlags} flags - Values keyed by flag key.
   * @returns {Promise<void>}
   */
  async setTokenFlags(token, flags) {
    const tokenDocument = resolveTokenDocument(token);
    if (!flags || typeof flags !== "object") {
      throw new TypeError("The token flags must be an object keyed by flag key.");
    }
    const updates = {};
    for (const [key, value] of Object.entries(flags)) {
      assertTokenFlagKey(key);
      // Foundry 14 removes a data field with the ForcedDeletion operator instead of the legacy "-=" key.
      updates[`flags.${MODULE_ID}.${key}`] = value === null ? new foundry.data.operators.ForcedDeletion() : value;
    }
    if (Object.keys(updates).length === 0) return;
    await this.#whenReady;
    await tokenDocument.update(updates);
    const placeable = token?.document ? token : globalThis.canvas?.tokens?.get?.(tokenDocument.id);
    placeable?.refresh?.();
  }

  /**
   * Read serializable diagnostics for this client.
   * @returns {ModuleStatus}
   */
  getStatus() {
    return {
      id: this.id,
      title: this.title,
      version: this.version,
      ready: this.ready,
      status: this.status,
      socketActive: this.#socket?.active ?? false,
      socketProvider: this.#socket?.active ? this.#socket.provider : null,
    };
  }

  /**
   * Render the client settings window, sharing any pending render.
   * @returns {Promise<SettingsView>}
   */
  async open() {
    await this.#whenReady;
    this.#opening ??= Promise.resolve().then(this.#openApplication);
    const operation = this.#opening;
    try {
      return await operation;
    } finally {
      if (this.#opening === operation) this.#opening = null;
    }
  }

  /**
   * Render the client settings window, sharing any pending render.
   * @returns {Promise<SettingsView>}
   */
  openSettings() {
    return this.open();
  }

  /**
   * Resolve the readiness promise after initialization completes.
   * @internal
   * @returns {void}
   */
  _markReady() {
    if (this.#status !== "initializing") return;
    this.#status = "ready";
    this.#resolveReady(this);
  }

  /**
   * Reject readiness and retain the startup failure.
   * @internal
   * @param {unknown} error
   * @returns {void}
   */
  _failInitialization(error) {
    if (this.#status !== "initializing") return;
    this.#error = error instanceof Error ? error : new Error(String(error));
    this.#status = "failed";
    this.#rejectReady(this.#error);
  }
}

let settingsApplication;

/**
 * Create or reuse the module settings application.
 * @returns {Promise<SettingsView>}
 */
async function openModuleSettings() {
  if (!settingsApplication) {
    const { ModuleSettingsApplication } = await import("./applications/module-settings.js");
    settingsApplication = new ModuleSettingsApplication();
  }
  await settingsApplication.render({ force: true });
  return settingsApplication;
}

/** Shared API registered on the installed Foundry module. */
export const moduleApi = new ModuleApi();
/**
 * Complete the shared API's startup.
 * @returns {void}
 */
export const markModuleReady = () => moduleApi._markReady();
/**
 * Record a failure in the shared API.
 * @param {unknown} error
 * @returns {void}
 */
export const failModuleInitialization = (error) => moduleApi._failInitialization(error);
