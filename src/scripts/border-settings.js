/**
 * Register the Border Control world and client settings.
 * @module
 */

import { BorderFrame } from "./border-control.js";
import { BORDER_COLOR_SETTING_KEYS, BORDER_SETTING_KEYS, MODULE_ID, translationKey } from "./constants.js";
import {
  dispositionColorHex,
  normalizeHexColor,
  readBorderSetting,
  resolveRenderedElement,
} from "./lib/border-utils.js";

/** Fallback colors used when the core disposition colors are unavailable. */
const DEFAULT_COLORS = Object.freeze({
  CONTROLLED: "#ff9829",
  HOSTILE: "#e72124",
  FRIENDLY: "#43dfdf",
  NEUTRAL: "#f1d836",
  PARTY: "#33bc4e",
  SECRET: "#a612d4",
});

/**
 * Create the numeric field used for the border width setting.
 * @returns {typeof Number | object}
 */
function borderWidthField() {
  const thickness = globalThis.CONFIG?.Canvas?.objectBorderThickness ?? 4;
  const NumberField = globalThis.foundry?.data?.fields?.NumberField;
  if (typeof NumberField !== "function") return Number;
  return new NumberField({
    required: true,
    initial: thickness,
    nullable: false,
    min: 1,
    max: thickness * 6,
    step: 1,
    integer: true,
    positive: true,
  });
}

/**
 * Create the numeric field used for the hidden token border opacity setting.
 * @returns {typeof Number | object}
 */
function hiddenOpacityField() {
  const NumberField = globalThis.foundry?.data?.fields?.NumberField;
  if (typeof NumberField !== "function") return Number;
  return new NumberField({
    required: true,
    initial: 0.5,
    nullable: false,
    min: 0,
    max: 1,
    step: 0.05,
  });
}

/**
 * Register one Border Control setting.
 * @param {string} key - Setting key.
 * @param {object} definition - Setting definition.
 * @param {string} definition.label - Localization segment under `Settings.Border`.
 * @param {"world" | "client"} definition.scope - Setting scope.
 * @param {unknown} definition.type - Setting type or data field.
 * @param {unknown} [definition.default] - Default value.
 * @param {Record<string, string>} [definition.choices] - Selectable values.
 * @param {boolean} [definition.config] - Whether the setting is shown in the settings window.
 * @param {boolean} [definition.requiresReload] - Whether a reload is required after a change.
 * @param {(value: unknown) => void} [definition.onChange] - Callback invoked after a change.
 * @returns {void}
 */
function register(key, { label, scope, type, default: initial, choices, config = true, requiresReload, onChange }) {
  const definition = {
    name: translationKey(`Settings.Border.${label}.Name`),
    hint: translationKey(`Settings.Border.${label}.Hint`),
    scope,
    config,
    type,
  };
  if (initial !== undefined) definition.default = initial;
  if (choices) definition.choices = choices;
  if (requiresReload) definition.requiresReload = true;
  if (onChange) definition.onChange = onChange;
  game.settings.register(MODULE_ID, key, definition);
}

/**
 * Register one hex color setting that redraws the borders after a change.
 * @param {string} key - Setting key.
 * @param {string} label - Localization segment under `Settings.Border`.
 * @param {string} initial - Default hex color.
 * @param {"world" | "client"} scope - Setting scope.
 * @returns {void}
 */
function registerColor(key, label, initial, scope) {
  register(key, {
    label,
    scope,
    type: String,
    default: initial,
    onChange: () => BorderFrame.refreshTokens(),
  });
}

/**
 * Add a color picker beside each registered color setting.
 * @param {unknown} _app - Settings application instance.
 * @param {unknown} element - Rendered settings element.
 * @returns {void}
 */
function addColorPickers(_app, element) {
  const root = resolveRenderedElement(element);
  if (!root) return;
  for (const key of BORDER_COLOR_SETTING_KEYS) {
    const input = root.querySelector(`input[name="${MODULE_ID}.${key}"]`);
    if (!input || input.dataset.borderControlPicker === "true") continue;
    const picker = document.createElement("input");
    picker.type = "color";
    picker.value = normalizeHexColor(readBorderSetting(key), "#000000");
    picker.dataset.borderControlPicker = "true";
    picker.addEventListener("input", () => {
      input.value = picker.value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    input.after(picker);
  }
}

/**
 * Whether the border replacement is enabled for this world.
 * @returns {boolean}
 */
export function isBorderControlEnabled() {
  return Boolean(readBorderSetting(BORDER_SETTING_KEYS.enabled));
}

/**
 * Register every Border Control setting and the settings window helpers.
 * @returns {void}
 */
export function registerBorderSettings() {
  const refresh = () => BorderFrame.refreshTokens();

  register(BORDER_SETTING_KEYS.enabled, {
    label: "Enabled",
    scope: "world",
    type: Boolean,
    default: true,
    requiresReload: true,
  });
  register(BORDER_SETTING_KEYS.removeBorders, {
    label: "RemoveBorders",
    scope: "world",
    type: String,
    default: "0",
    choices: {
      0: translationKey("Settings.Border.RemoveBorders.None"),
      1: translationKey("Settings.Border.RemoveBorders.NonOwned"),
      2: translationKey("Settings.Border.RemoveBorders.All"),
    },
    onChange: refresh,
  });
  register(BORDER_SETTING_KEYS.permanentBorder, {
    label: "PermanentBorder",
    scope: "world",
    type: Boolean,
    default: false,
    onChange: refresh,
  });
  register(BORDER_SETTING_KEYS.borderWidth, {
    label: "BorderWidth",
    scope: "world",
    type: borderWidthField(),
    onChange: refresh,
  });
  register(BORDER_SETTING_KEYS.borderGridScale, {
    label: "BorderGridScale",
    scope: "world",
    type: Boolean,
    default: false,
    onChange: refresh,
  });
  register(BORDER_SETTING_KEYS.borderOffset, {
    label: "BorderOffset",
    scope: "world",
    type: Number,
    default: 0,
    onChange: refresh,
  });
  register(BORDER_SETTING_KEYS.circleBorders, {
    label: "CircleBorders",
    scope: "world",
    type: Boolean,
    default: false,
    onChange: refresh,
  });
  register(BORDER_SETTING_KEYS.zoomScaling, {
    label: "ZoomScaling",
    scope: "world",
    type: Boolean,
    default: true,
    onChange: refresh,
  });
  register(BORDER_SETTING_KEYS.scaleBorder, {
    label: "ScaleBorder",
    scope: "world",
    type: Boolean,
    default: false,
    onChange: refresh,
  });
  register(BORDER_SETTING_KEYS.hiddenTokenAlpha, {
    label: "HiddenTokenAlpha",
    scope: "world",
    type: hiddenOpacityField(),
    onChange: refresh,
  });
  register(BORDER_SETTING_KEYS.hudEnable, {
    label: "HudEnable",
    scope: "world",
    type: Boolean,
    default: true,
  });
  register(BORDER_SETTING_KEYS.hudColumn, {
    label: "HudColumn",
    scope: "world",
    type: String,
    default: "Right",
    choices: {
      Left: translationKey("Settings.Border.HudColumn.Left"),
      Right: translationKey("Settings.Border.HudColumn.Right"),
    },
  });
  register(BORDER_SETTING_KEYS.hudTopBottom, {
    label: "HudTopBottom",
    scope: "world",
    type: String,
    default: "Bottom",
    choices: {
      Top: translationKey("Settings.Border.HudTopBottom.Top"),
      Bottom: translationKey("Settings.Border.HudTopBottom.Bottom"),
    },
  });

  const colorDefault = (key) => dispositionColorHex(key, DEFAULT_COLORS[key]);
  registerColor(BORDER_SETTING_KEYS.controlledColor, "ControlledColor", colorDefault("CONTROLLED"), "client");
  registerColor(BORDER_SETTING_KEYS.controlledColorEx, "ControlledColorEx", "#000000", "client");
  registerColor(BORDER_SETTING_KEYS.hostileColor, "HostileColor", colorDefault("HOSTILE"), "client");
  registerColor(BORDER_SETTING_KEYS.hostileColorEx, "HostileColorEx", "#000000", "client");
  registerColor(BORDER_SETTING_KEYS.friendlyColor, "FriendlyColor", colorDefault("FRIENDLY"), "client");
  registerColor(BORDER_SETTING_KEYS.friendlyColorEx, "FriendlyColorEx", "#000000", "client");
  registerColor(BORDER_SETTING_KEYS.neutralColor, "NeutralColor", colorDefault("NEUTRAL"), "client");
  registerColor(BORDER_SETTING_KEYS.neutralColorEx, "NeutralColorEx", "#000000", "client");
  registerColor(BORDER_SETTING_KEYS.partyColor, "PartyColor", colorDefault("PARTY"), "client");
  registerColor(BORDER_SETTING_KEYS.partyColorEx, "PartyColorEx", "#000000", "client");
  registerColor(BORDER_SETTING_KEYS.secretColor, "SecretColor", colorDefault("SECRET"), "client");
  registerColor(BORDER_SETTING_KEYS.secretColorEx, "SecretColorEx", "#000000", "client");
  registerColor(BORDER_SETTING_KEYS.actorFolderColorEx, "ActorFolderColorEx", "#000000", "world");
  register(BORDER_SETTING_KEYS.customDispositionColorEx, {
    label: "CustomDispositionColorEx",
    scope: "world",
    type: String,
    default: "#000000",
    config: false,
  });
  register(BORDER_SETTING_KEYS.colorFrom, {
    label: "ColorFrom",
    scope: "world",
    type: String,
    default: "token-disposition",
    choices: {
      "token-disposition": translationKey("Settings.Border.ColorFrom.TokenDisposition"),
      "actor-folder-color": translationKey("Settings.Border.ColorFrom.ActorFolderColor"),
    },
    onChange: refresh,
  });

  Hooks.on("renderSettingsConfig", addColorPickers);
  Hooks.on("render", (app, element) => {
    if (app?.constructor?.name === "SettingsConfig") addColorPickers(app, element);
  });
}
