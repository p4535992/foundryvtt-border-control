/**
 * Select the wrapper implementation and register module hooks.
 * @module
 */

import { BorderFrame } from "./border-control.js";
import { isBorderControlEnabled } from "./border-settings.js";
import { MODULE_ID, translationKey } from "./constants.js";
import { getLibWrapper } from "./lib/libwrapper-shim.js";
import { logger } from "./logger.js";

let fallbackWarningScheduled = false;

/** Global path of the Token placeable class, which Foundry 14 namespaces under foundry.canvas.placeables. */
const TOKEN_CLASS = "foundry.canvas.placeables.Token";

/**
 * Collect the wrapper definitions that are active for the current world.
 * The border refresh is replaced outright, while the border color lookup and the
 * Dynamic Token Ring color lookup stay wrappers so the original core lookups still run
 * when this module does not draw the border or has no ring color to apply.
 * @returns {{target: string, wrapper: (...args: unknown[]) => unknown, type: string, options: object}[]}
 */
function getConfiguredDefinitions() {
  if (!isBorderControlEnabled()) return [];
  return [
    {
      target: `${TOKEN_CLASS}.prototype._refreshBorder`,
      wrapper: BorderFrame.newBorder,
      type: "OVERRIDE",
      options: {},
    },
    {
      target: `${TOKEN_CLASS}.prototype._refreshState`,
      wrapper: BorderFrame.newBorderState,
      type: "WRAPPER",
      options: {},
    },
    {
      target: `${TOKEN_CLASS}.prototype._getBorderColor`,
      wrapper: BorderFrame.newBorderColor,
      type: "WRAPPER",
      options: {},
    },
    {
      target: `${TOKEN_CLASS}.prototype.getRingColors`,
      wrapper: BorderFrame.newRingColors,
      type: "WRAPPER",
      options: {},
    },
  ];
}

/**
 * Notify the GM once when the basic wrapper implementation is in use.
 * @returns {void}
 */
function warnAboutFallback() {
  if (fallbackWarningScheduled) return;
  fallbackWarningScheduled = true;
  logger.warn("Using the basic libWrapper fallback. Enable libWrapper for better compatibility.");

  /**
   * Notify the GM once when the basic wrapper implementation is in use.
   * @returns {void}
   */
  const notify = () => {
    if (game.user?.isGM) {
      ui.notifications.warn(game.i18n.localize(translationKey("Warnings.LibWrapperFallback")));
    }
  };
  if (game.ready) notify();
  else Hooks.once("ready", notify);
}

/**
 * Register a wrapper with the selected implementation.
 * @param {string} target
 * @param {(...args: unknown[]) => unknown} wrapper
 * @param {string} [type]
 * @param {{chain?: boolean, bind?: unknown[]}} [options]
 * @returns {unknown}
 */
export function registerWrapper(target, wrapper, type = "WRAPPER", options = {}) {
  const implementation = getLibWrapper();
  const registration = implementation.register(MODULE_ID, target, wrapper, type, options);
  if (implementation.is_fallback) warnAboutFallback();
  return registration;
}

/**
 * Install wrappers declared by the module configuration.
 * @returns {void}
 */
export function registerConfiguredWrappers() {
  for (const { target, wrapper, type, options } of getConfiguredDefinitions()) {
    registerWrapper(target, wrapper, type, options);
  }
}
