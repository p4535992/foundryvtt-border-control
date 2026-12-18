/**
 * Register services and settings at initialization.
 * @module
 */

import { moduleApi } from "../api.js";
import { registerBorderSettings } from "../border-settings.js";
import { HandlebarsHelpers } from "../handlebars-helpers.js";
import { registerModuleApi } from "../module-registry.js";
import { registerSettings } from "../settings.js";
import { registerSocketHandlers } from "../socket/handlers.js";

/**
 * Register the API, client settings, border settings, Handlebars helpers and query handlers.
 * @returns {void}
 */
export function onInit() {
  registerModuleApi(moduleApi);
  registerSettings();
  registerBorderSettings();
  HandlebarsHelpers.register();
  registerSocketHandlers();
}
