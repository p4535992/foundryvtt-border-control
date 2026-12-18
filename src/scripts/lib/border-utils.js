/**
 * Provide the color, number and DOM helpers shared by the border modules.
 * @module
 */

import { MODULE_ID } from "../constants.js";

/**
 * Check whether a value is a finite number.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isRealNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Read a setting value owned by this module.
 * @param {string} key
 * @returns {unknown}
 */
export function readBorderSetting(key) {
  return globalThis.game?.settings?.get(MODULE_ID, key);
}

/**
 * Normalize a color value to a lowercase `#rrggbb` string.
 * @param {unknown} value
 * @param {string} [fallback]
 * @returns {string}
 */
export function normalizeHexColor(value, fallback = "#000000") {
  const raw = String(value ?? "").trim();
  const digits = raw.startsWith("#") ? raw.slice(1) : raw;
  if (/^[0-9a-f]{6}$/iu.test(digits)) return `#${digits.toLowerCase()}`;
  if (/^[0-9a-f]{3}$/iu.test(digits)) {
    const expanded = digits.replace(/./gu, (digit) => `${digit}${digit}`);
    return `#${expanded.toLowerCase()}`;
  }
  return fallback;
}

/**
 * Convert a color value to the numeric representation used by PixiJS.
 * @param {unknown} value
 * @param {number} [fallback]
 * @returns {number}
 */
export function hexColorToNumber(value, fallback = 0) {
  const parsed = Number.parseInt(normalizeHexColor(value, "").slice(1), 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Read a disposition color from the canvas configuration as a hex string.
 * @param {string} key - Disposition key, for example `HOSTILE`.
 * @param {string} fallback - Color used when the core configuration has no value.
 * @returns {string}
 */
export function dispositionColorHex(key, fallback) {
  const value = globalThis.CONFIG?.Canvas?.dispositionColors?.[key];
  if (typeof value === "string" && value.length > 0) return normalizeHexColor(value, fallback);
  if (isRealNumber(value)) return `#${value.toString(16).padStart(6, "0")}`;
  if (typeof value?.css === "string" && value.css.length > 0) return normalizeHexColor(value.css, fallback);
  return fallback;
}

/**
 * Read a disposition color from the canvas configuration as a hex number.
 * @param {string} key - Disposition key, for example `HOSTILE`.
 * @param {string} fallback - Color used when the core configuration has no value.
 * @returns {number}
 */
export function dispositionColorNumber(key, fallback) {
  return hexColorToNumber(dispositionColorHex(key, fallback));
}

/**
 * Resolve the rendered root element from a Foundry render hook argument.
 * @param {unknown} html - Rendered element or a jQuery-like wrapper.
 * @returns {HTMLElement | null}
 */
export function resolveRenderedElement(html) {
  if (html instanceof HTMLElement) return html;
  const wrapped = html?.[0];
  if (wrapped instanceof HTMLElement) return wrapped;
  if (html?.element instanceof HTMLElement) return html.element;
  return null;
}
