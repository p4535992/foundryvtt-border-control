/**
 * Activate the query service and publish the ready hook.
 * @module
 */

import { markModuleReady, moduleApi } from "../api.js";
import { BorderFrame } from "../border-control.js";
import { isBorderControlEnabled } from "../border-settings.js";
import { BORDER_SETTING_KEYS, MODULE_ID, MODULE_PATH } from "../constants.js";
import { readBorderSetting } from "../lib/border-utils.js";
import { registerModuleSocket } from "../module-registry.js";
import { moduleSocket } from "../socket/module-socket.js";

/** Application class names that receive the border controls through the generic render hook. */
const BORDER_RENDER_HANDLERS = new Map([
  [
    "TokenConfig",
    (app, element) => {
      void BorderFrame.renderTokenConfig(app, element);
    },
  ],
  ["TokenHUD", (app, element) => BorderFrame.addBorderToggle(app, element)],
]);

/**
 * Register the token hooks that draw and configure borders.
 * @returns {void}
 */
function registerBorderHooks() {
  if (!isBorderControlEnabled()) return;
  BorderFrame.onInit();
  Hooks.on("renderTokenConfig", (config, html) => {
    void BorderFrame.renderTokenConfig(config, html);
  });
  Hooks.on("renderTokenHUD", (app, html) => BorderFrame.addBorderToggle(app, html));
  Hooks.on("render", (app, element) => BORDER_RENDER_HANDLERS.get(app?.constructor?.name)?.(app, element));
  Hooks.on("createToken", (tokenDocument) => BorderFrame.onTokenCreated(tokenDocument));
  Hooks.on("updateToken", (tokenDocument, changes) => BorderFrame.onTokenUpdated(tokenDocument, changes));
  Hooks.on("canvasPan", () => {
    if (readBorderSetting(BORDER_SETTING_KEYS.zoomScaling)) BorderFrame.refreshTokens();
  });
  BorderFrame.refreshTokens();
}

/**
 * Activate services, register the border hooks and announce API readiness.
 * @returns {Promise<void>}
 */
export async function onReady() {
  await foundry.applications.handlebars.loadTemplates([
    `${MODULE_PATH}/templates/module-settings.hbs`,
    `${MODULE_PATH}/templates/token-config.hbs`,
  ]);
  moduleSocket.activate();
  try {
    registerModuleSocket(moduleSocket);
  } catch (error) {
    moduleSocket.deactivate();
    throw error;
  }
  registerBorderHooks();
  markModuleReady();
  Hooks.callAll(`${MODULE_ID}.ready`, moduleApi);
}
