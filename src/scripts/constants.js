/**
 * Define the package identity, namespaced localization keys and token flags.
 * @module
 */

/** Stable Foundry package identifier. */
export const MODULE_ID = "border-control";
/** Display name used in application windows. */
export const MODULE_TITLE = "Border Control";
/** Source version validated against the manifest. */
export const MODULE_VERSION = "14.0.1";
/** Base path for resources served by this module. */
export const MODULE_PATH = `modules/${MODULE_ID}`;

/**
 * Token flags owned by this module.
 * @readonly
 * @enum {string}
 */
export const BORDER_FLAGS = Object.freeze({
  /** Draw the border frame without replacing the disposition color. */
  DRAW_FRAME: "borderDrawFrame",
  /** Hide the border of this token. */
  DISABLE: "noBorder",
  /** Custom inner border color stored as a hex string. */
  CUSTOM_COLOR_INT: "borderCustomColorInt",
  /** Custom outer border color stored as a hex string. */
  CUSTOM_COLOR_EXT: "borderCustomColorExt",
  /** Custom frame opacity stored as a number. */
  CUSTOM_FRAME_OPACITY: "borderCustomFrameOpacity",
  /** Custom base opacity stored as a number. */
  CUSTOM_BASE_OPACITY: "borderCustomBaseOpacity",
});

/**
 * Settings keys registered by this module.
 * @readonly
 * @enum {string}
 */
export const BORDER_SETTING_KEYS = Object.freeze({
  /** Master switch for the border replacement. */
  enabled: "borderControlEnabled",
  /** Border removal mode: "0" none, "1" non-owned, "2" all. */
  removeBorders: "removeBorders",
  /** Keep borders visible and double the width of controlled tokens. */
  permanentBorder: "permanentBorder",
  /** Border thickness in pixels. */
  borderWidth: "borderWidth",
  /** Scale the border thickness with the grid size. */
  borderGridScale: "borderGridScale",
  /** Additional border offset in pixels. */
  borderOffset: "borderOffset",
  /** Draw every border as a circle. */
  circleBorders: "circleBorders",
  /** Scale the border thickness with the canvas zoom. */
  zoomScaling: "zoomScaling",
  /** Follow the token texture scale. */
  scaleBorder: "scaleBorder",
  /** Show the border toggle in the token HUD. */
  hudEnable: "hudEnable",
  /** HUD column that hosts the border toggle. */
  hudColumn: "hudColumn",
  /** HUD column edge that hosts the border toggle. */
  hudTopBottom: "hudTopBottom",
  /** Source of the border color: "token-disposition" or "actor-folder-color". */
  colorFrom: "color-from",
  /** Client color for controlled tokens. */
  controlledColor: "controlledColor",
  /** Client outer color for controlled tokens. */
  controlledColorEx: "controlledColorEx",
  /** Client color for hostile tokens. */
  hostileColor: "hostileColor",
  /** Client outer color for hostile tokens. */
  hostileColorEx: "hostileColorEx",
  /** Client color for friendly tokens. */
  friendlyColor: "friendlyColor",
  /** Client outer color for friendly tokens. */
  friendlyColorEx: "friendlyColorEx",
  /** Client color for neutral tokens. */
  neutralColor: "neutralColor",
  /** Client outer color for neutral tokens. */
  neutralColorEx: "neutralColorEx",
  /** Client color for party tokens. */
  partyColor: "partyColor",
  /** Client outer color for party tokens. */
  partyColorEx: "partyColorEx",
  /** Client color for secret tokens. */
  secretColor: "secretColor",
  /** Client outer color for secret tokens. */
  secretColorEx: "secretColorEx",
  /** World outer color for the actor folder color source. */
  actorFolderColorEx: "actorFolderColorEx",
  /** World outer color for the reserved custom disposition source. */
  customDispositionColorEx: "customDispositionColorEx",
  /** Opacity of the border of a token hidden from the players. */
  hiddenTokenAlpha: "hiddenTokenAlpha",
});

/** Settings keys that hold a hex color and receive a color picker in the settings window. */
export const BORDER_COLOR_SETTING_KEYS = Object.freeze([
  BORDER_SETTING_KEYS.controlledColor,
  BORDER_SETTING_KEYS.controlledColorEx,
  BORDER_SETTING_KEYS.hostileColor,
  BORDER_SETTING_KEYS.hostileColorEx,
  BORDER_SETTING_KEYS.friendlyColor,
  BORDER_SETTING_KEYS.friendlyColorEx,
  BORDER_SETTING_KEYS.neutralColor,
  BORDER_SETTING_KEYS.neutralColorEx,
  BORDER_SETTING_KEYS.partyColor,
  BORDER_SETTING_KEYS.partyColorEx,
  BORDER_SETTING_KEYS.secretColor,
  BORDER_SETTING_KEYS.secretColorEx,
  BORDER_SETTING_KEYS.actorFolderColorEx,
]);

/**
 * Read the installed version, falling back to the authored module version.
 * @returns {string}
 */
export function getModuleVersion() {
  return globalThis.game?.modules?.get(MODULE_ID)?.version ?? MODULE_VERSION;
}

/**
 * Qualify a localization key with the module identifier.
 * @param {string} key
 * @returns {string}
 */
export function translationKey(key) {
  return `${MODULE_ID}.${key}`;
}
