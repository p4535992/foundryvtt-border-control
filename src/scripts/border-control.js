/**
 * Draw the token borders and provide the token configuration and HUD controls.
 * @module
 */

/** @import { BorderControlGraphic } from "./models/border-control-graphic.js" */
/** @import { TokenDocumentView, TokenPlaceable } from "./types.js" */

import { BORDER_FLAGS, BORDER_SETTING_KEYS, MODULE_ID, MODULE_PATH, translationKey } from "./constants.js";
import { reportError } from "./logger.js";
import {
  dispositionColorNumber,
  isRealNumber,
  normalizeHexColor,
  readBorderSetting,
  resolveRenderedElement,
} from "./lib/border-utils.js";
import { BorderControlGraphic } from "./models/border-control-graphic.js";

/** Disposition override keys paired with their inner and outer color settings. */
const DISPOSITION_COLOR_SETTINGS = Object.freeze([
  ["CONTROLLED", BORDER_SETTING_KEYS.controlledColor, BORDER_SETTING_KEYS.controlledColorEx],
  ["FRIENDLY", BORDER_SETTING_KEYS.friendlyColor, BORDER_SETTING_KEYS.friendlyColorEx],
  ["NEUTRAL", BORDER_SETTING_KEYS.neutralColor, BORDER_SETTING_KEYS.neutralColorEx],
  ["HOSTILE", BORDER_SETTING_KEYS.hostileColor, BORDER_SETTING_KEYS.hostileColorEx],
  ["PARTY", BORDER_SETTING_KEYS.partyColor, BORDER_SETTING_KEYS.partyColorEx],
  ["SECRET", BORDER_SETTING_KEYS.secretColor, BORDER_SETTING_KEYS.secretColorEx],
]);

/** Neutral color used when no configured color matches the token. */
const FALLBACK_COLOR = "#f1d836";

/** Tolerance in pixels when comparing a core shape with the token box. */
const SHAPE_EPSILON = 1;

/** Default border opacity applied to a hidden token, matching the core hidden token alpha. */
const HIDDEN_BORDER_ALPHA = 0.5;

/**
 * Stacking order used when the core keeps the border behind the other token children.
 * The border Graphics is a child of the Token placeable, so the same order as the bars and the
 * nameplate keeps it above the sibling border containers added at the start of the token children,
 * such as the token-factions frame, and below the token bars and nameplate.
 */
const BORDER_STACK_Z_INDEX = 0;

/**
 * Build a border description from two authored hex colors.
 * @param {unknown} innerHex - Inner border color.
 * @param {unknown} outerHex - Outer border color.
 * @param {string} [icon] - Icon class describing the color source.
 * @returns {BorderControlGraphic}
 */
function createGraphic(innerHex, outerHex, icon = "") {
  return new BorderControlGraphic({
    INT_S: normalizeHexColor(innerHex, "#000000"),
    EX_S: normalizeHexColor(outerHex, "#000000"),
    ICON: icon ?? "",
  });
}

/**
 * Parse a numeric value with a fallback.
 * @param {unknown} value
 * @param {number} fallback
 * @returns {number}
 */
function toFiniteNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Check whether the token border is currently highlighted.
 * Foundry 14 raises `highlightObjects` only while the highlight key is held, so the active token
 * layer is what keeps the disposition colors on the idle tokens of the canvas in use.
 * @param {TokenPlaceable} token - Token placeable.
 * @param {boolean} hoverActive - Whether the hover state is active.
 * @returns {boolean}
 */
function isBorderHighlighted(token, hoverActive) {
  if (hoverActive) return true;
  if (token.layer?.highlightObjects) return true;
  if (token.layer?.active) return true;
  return Boolean(readBorderSetting(BORDER_SETTING_KEYS.permanentBorder));
}

/**
 * Read the border opacity applied to a hidden token.
 * @returns {number} Opacity between 0 and 1, falling back to the core hidden token alpha.
 */
function hiddenBorderAlpha() {
  const value = Number(readBorderSetting(BORDER_SETTING_KEYS.hiddenTokenAlpha));
  if (!Number.isFinite(value)) return HIDDEN_BORDER_ALPHA;
  return Math.min(Math.max(value, 0), 1);
}

/**
 * Check whether the token renders a core Dynamic Token Ring, which draws the border itself.
 * @param {TokenPlaceable} token - Token placeable.
 * @returns {boolean}
 */
function isDynamicRingActive(token) {
  return Boolean(token?.hasDynamicRing);
}

/**
 * Convert a numeric border color into a core Color instance.
 * @param {unknown} value - Hex color number.
 * @returns {object | null} Color instance, or null when the color or the core Color class is unavailable.
 */
function createRingColor(value) {
  if (!isRealNumber(value)) return null;
  const ColorClass = globalThis.foundry?.utils?.Color;
  if (typeof ColorClass !== "function") return null;
  return typeof ColorClass.from === "function" ? ColorClass.from(value) : new ColorClass(value);
}

/** Tokens whose ring color lookup was wrapped on the instance because the system class overrides the core hook. */
const ringColorTokens = new WeakSet();

/**
 * Wrap the ring color lookup of one token instance, so the module color also reaches the Dynamic Token Ring
 * of a system whose Token class overrides `getRingColors` without calling the core method, as dnd5e does.
 * @param {TokenPlaceable} token - Token placeable with a Dynamic Token Ring.
 * @returns {boolean} Whether this call added the wrapper.
 */
function wrapRingColors(token) {
  if (ringColorTokens.has(token)) return false;
  const original = token?.getRingColors;
  if (typeof original !== "function") return false;
  ringColorTokens.add(token);
  token.getRingColors = function ringColorLookup() {
    const colors = original.call(this) ?? {};
    if (!BorderFrame.isBorderActive(this)) return colors;
    const ring = createRingColor(BorderFrame.selectBorderGraphic(this)?.INT);
    if (!ring) return colors;
    return { ...colors, ring };
  };
  return true;
}

/**
 * Check whether the canvas grid uses hexagonal cells.
 * @param {object} [grid] - Grid layer or grid implementation.
 * @returns {boolean}
 */
function isHexGrid(grid) {
  if (!grid) return false;
  if (grid.isHexagonal) return true;
  const types = globalThis.CONST?.GRID_TYPES ?? {};
  return [types.HEXEVENQ, types.HEXEVENR, types.HEXODDQ, types.HEXODDR].includes(grid.type);
}

/**
 * Resolve the thickness, offset and scale used to draw one border.
 * @param {TokenPlaceable} token - Token placeable.
 * @returns {{thickness: number, offset: number, gridScale: number, scale: number}}
 */
function resolveBorderGeometry(token) {
  let thickness = toFiniteNumber(readBorderSetting(BORDER_SETTING_KEYS.borderWidth), 0);
  if (thickness <= 0) thickness = globalThis.CONFIG?.Canvas?.objectBorderThickness ?? 4;
  if (readBorderSetting(BORDER_SETTING_KEYS.zoomScaling)) {
    thickness /= Math.min(1, globalThis.canvas?.stage?.scale?.x ?? 1);
  }
  if (readBorderSetting(BORDER_SETTING_KEYS.permanentBorder) && token.controlled) thickness *= 2;
  const offset = toFiniteNumber(readBorderSetting(BORDER_SETTING_KEYS.borderOffset), 0);
  const gridScale = readBorderSetting(BORDER_SETTING_KEYS.borderGridScale)
    ? (globalThis.canvas?.dimensions?.size ?? 100) / 100
    : 1;
  const scale = readBorderSetting(BORDER_SETTING_KEYS.scaleBorder) ? (token.document?.texture?.scaleX ?? 1) : 1;
  return { thickness, offset, gridScale, scale };
}

/**
 * Resolve the polygon of the hexagonal grid cell that contains a single-cell token.
 * @param {TokenPlaceable} token - Token placeable.
 * @param {{offset: number, scale: number}} geometry - Border offset and texture scale.
 * @returns {{x: number, y: number}[] | null} Polygon points relative to the border origin, or null when the border is not hexagonal.
 */
function buildHexBorderPoints(token, { offset, scale }) {
  const grid = globalThis.canvas?.grid;
  if (!isHexGrid(grid)) return null;
  if (token.document?.width !== 1 || token.document?.height !== 1) return null;

  const shape = grid.getShape?.();
  if (!Array.isArray(shape) || shape.length === 0) return null;

  const center = grid.getCenterPoint?.(
    token.center ?? { x: token.document.x + token.w / 2, y: token.document.y + token.h / 2 },
  );
  if (!center) return null;

  const size = toFiniteNumber(grid.size, 100) || 100;
  const grow = (size * scale + offset) / size;
  return shape.map((point) => ({
    x: center.x - token.document.x + point.x * grow,
    y: center.y - token.document.y + point.y * grow,
  }));
}

/**
 * Read the shape computed by the core Token class.
 * @param {TokenPlaceable} token - Token placeable.
 * @returns {object | null} Core shape, or null when the token exposes none.
 */
function readCoreShape(token) {
  const shape = token.shape ?? token.getShape?.();
  return shape && typeof shape === "object" ? shape : null;
}

/**
 * Read the vertices of a core polygon shape.
 * @param {object} shape - Core shape.
 * @returns {{x: number, y: number}[] | null} Polygon vertices, or null when the shape is not a polygon.
 */
function polygonPoints(shape) {
  const raw = shape.points;
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const points = [];
  if (isRealNumber(raw[0])) {
    for (let index = 0; index + 1 < raw.length; index += 2) {
      points.push({ x: raw[index], y: raw[index + 1] });
    }
  } else {
    for (const point of raw) {
      if (isRealNumber(point?.x) && isRealNumber(point?.y)) points.push({ x: point.x, y: point.y });
    }
  }
  return points.length >= 3 ? points : null;
}

/**
 * Read the geometry of a core circle shape.
 * @param {object} shape - Core shape.
 * @returns {{x: number, y: number, radius: number} | null} Circle geometry, or null when the shape is not a circle.
 */
function circleGeometry(shape) {
  if (!isRealNumber(shape.radius) || shape.radius <= 0) return null;
  if (!isRealNumber(shape.x) || !isRealNumber(shape.y)) return null;
  return { x: shape.x, y: shape.y, radius: shape.radius };
}

/**
 * Read the geometry of a core ellipse shape.
 * @param {object} shape - Core shape.
 * @returns {{x: number, y: number, halfWidth: number, halfHeight: number} | null} Ellipse geometry, or null when the shape is not an ellipse.
 */
function ellipseGeometry(shape) {
  const halfWidth = shape.halfWidth ?? shape.radiusX;
  const halfHeight = shape.halfHeight ?? shape.radiusY;
  if (!isRealNumber(halfWidth) || !isRealNumber(halfHeight) || halfWidth <= 0 || halfHeight <= 0) return null;
  if (!isRealNumber(shape.x) || !isRealNumber(shape.y)) return null;
  return { x: shape.x, y: shape.y, halfWidth, halfHeight };
}

/**
 * Read the geometry of a core rectangle shape.
 * @param {object} shape - Core shape.
 * @returns {{x: number, y: number, width: number, height: number} | null} Rectangle geometry, or null when the shape is not a rectangle.
 */
function rectGeometry(shape) {
  if (!isRealNumber(shape.width) || !isRealNumber(shape.height) || shape.width <= 0 || shape.height <= 0) return null;
  if (!isRealNumber(shape.x) || !isRealNumber(shape.y)) return null;
  return { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
}

/**
 * Compute the bounding box of polygon vertices.
 * @param {{x: number, y: number}[]} points - Polygon vertices.
 * @returns {{minX: number, minY: number, maxX: number, maxY: number}}
 */
function polygonBounds(points) {
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const point of points) {
    bounds.minX = Math.min(bounds.minX, point.x);
    bounds.minY = Math.min(bounds.minY, point.y);
    bounds.maxX = Math.max(bounds.maxX, point.x);
    bounds.maxY = Math.max(bounds.maxY, point.y);
  }
  return bounds;
}

/**
 * Resolve the translation that moves a core shape into border-local coordinates.
 * The border Graphics is a child of the Token placeable positioned at the token origin,
 * so a shape expressed around the token center is shifted by half the token size.
 * @param {TokenPlaceable} token - Token placeable.
 * @param {{minX: number, minY: number, maxX: number, maxY: number}} bounds - Shape bounds in core coordinates.
 * @returns {{dx: number, dy: number}}
 */
function shapeShift(token, bounds) {
  const width = bounds.maxX - bounds.minX;
  const height = bounds.maxY - bounds.minY;
  const centeredX = Math.abs(bounds.minX + bounds.maxX) <= SHAPE_EPSILON && Math.abs(width - token.w) <= SHAPE_EPSILON;
  const centeredY = Math.abs(bounds.minY + bounds.maxY) <= SHAPE_EPSILON && Math.abs(height - token.h) <= SHAPE_EPSILON;
  return { dx: centeredX ? token.w / 2 : 0, dy: centeredY ? token.h / 2 : 0 };
}

/**
 * Scale and offset one polygon vertex away from the token center.
 * @param {{x: number, y: number}} point - Vertex in core coordinates.
 * @param {{dx: number, dy: number}} shift - Translation into border-local coordinates.
 * @param {{x: number, y: number}} center - Token center in border-local coordinates.
 * @param {number} scale - Texture scale applied to the border.
 * @param {number} offset - Outward offset in pixels.
 * @returns {{x: number, y: number}}
 */
function growPoint(point, shift, center, scale, offset) {
  const x = point.x + shift.dx;
  const y = point.y + shift.dy;
  const dx = x - center.x;
  const dy = y - center.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return { x, y };
  const grow = scale + offset / distance;
  return { x: center.x + dx * grow, y: center.y + dy * grow };
}

/**
 * Build the border path that follows the shape computed by the core Token class.
 * @param {TokenPlaceable} token - Token placeable.
 * @param {{thickness: number, offset: number, scale: number}} geometry - Border thickness, offset and texture scale.
 * @returns {object | null} Border shape descriptor, or null when the token exposes no supported shape.
 */
function buildCoreBorderShape(token, { thickness, offset, scale }) {
  const shape = readCoreShape(token);
  if (!shape) return null;
  const center = { x: token.w / 2, y: token.h / 2 };

  const points = polygonPoints(shape);
  if (points) {
    const shift = shapeShift(token, polygonBounds(points));
    return { kind: "polygon", points: points.map((point) => growPoint(point, shift, center, scale, offset)) };
  }

  const circle = circleGeometry(shape);
  if (circle) {
    const shift = shapeShift(token, {
      minX: circle.x - circle.radius,
      minY: circle.y - circle.radius,
      maxX: circle.x + circle.radius,
      maxY: circle.y + circle.radius,
    });
    return {
      kind: "circle",
      x: circle.x + shift.dx,
      y: circle.y + shift.dy,
      radius: circle.radius * scale + thickness + offset,
    };
  }

  const ellipse = ellipseGeometry(shape);
  if (ellipse) {
    const shift = shapeShift(token, {
      minX: ellipse.x - ellipse.halfWidth,
      minY: ellipse.y - ellipse.halfHeight,
      maxX: ellipse.x + ellipse.halfWidth,
      maxY: ellipse.y + ellipse.halfHeight,
    });
    return {
      kind: "ellipse",
      x: ellipse.x + shift.dx,
      y: ellipse.y + shift.dy,
      halfWidth: ellipse.halfWidth * scale + thickness + offset,
      halfHeight: ellipse.halfHeight * scale + thickness + offset,
    };
  }

  const rect = rectGeometry(shape);
  if (rect) {
    const shift = shapeShift(token, {
      minX: rect.x,
      minY: rect.y,
      maxX: rect.x + rect.width,
      maxY: rect.y + rect.height,
    });
    const width = rect.width * scale + 2 * offset;
    const height = rect.height * scale + 2 * offset;
    return {
      kind: "rect",
      x: rect.x + shift.dx + (rect.width - width) / 2,
      y: rect.y + shift.dy + (rect.height - height) / 2,
      width,
      height,
    };
  }

  return null;
}

/**
 * Build the path and inner stroke width for one token border.
 * The border Graphics is a child of the Token placeable, so every path is expressed
 * relative to the border position, which is the token origin.
 * @param {TokenPlaceable} token - Token placeable.
 * @param {{thickness: number, offset: number, gridScale: number, scale: number}} geometry - Resolved geometry.
 * @returns {{shape: object, innerWidth: number}}
 */
function buildBorderShape(token, { thickness, offset, gridScale, scale }) {
  const innerWidth = Math.round(thickness / 2) * gridScale;
  if (readBorderSetting(BORDER_SETTING_KEYS.circleBorders)) {
    return {
      shape: { kind: "circle", x: token.w / 2, y: token.h / 2, radius: (token.w / 2) * scale + thickness + offset },
      innerWidth,
    };
  }
  const coreShape = buildCoreBorderShape(token, { thickness, offset, scale });
  if (coreShape) {
    return {
      shape: coreShape,
      innerWidth: coreShape.kind === "polygon" ? (thickness * gridScale) / 2 : innerWidth,
    };
  }
  const points = buildHexBorderPoints(token, { offset, scale });
  if (points) return { shape: { kind: "polygon", points }, innerWidth: (thickness * gridScale) / 2 };
  return {
    shape: { kind: "rect", x: 0, y: 0, width: token.w, height: token.h },
    innerWidth,
  };
}

/**
 * Stroke one border layer using the PixiJS v7 graphics API shipped with Foundry 14.
 * Foundry replaces `PIXI.Graphics` with the smooth graphics implementation, which keeps the
 * `lineStyle` plus `draw*` methods and has no `stroke` shortcut.
 * @param {object} border - Graphics instance owned by the token.
 * @param {object} shape - Border path descriptor: circle, ellipse, polygon or rectangle.
 * @param {{width: number, color: number, alignment: number}} style - Stroke style.
 * @returns {void}
 */
function strokeBorderShape(border, shape, style) {
  const stroke = { width: style.width, color: style.color, alignment: style.alignment, join: "round" };
  border.lineStyle(stroke);
  if (shape.kind === "circle") border.drawCircle(shape.x, shape.y, shape.radius);
  else if (shape.kind === "ellipse") border.drawEllipse(shape.x, shape.y, shape.halfWidth, shape.halfHeight);
  else if (shape.kind === "polygon") border.drawPolygon(shape.points);
  else border.drawRoundedRect(shape.x, shape.y, shape.width, shape.height, 3);
}

/**
 * Select the disposition color used when the token is not highlighted.
 * @param {TokenPlaceable} token - Token placeable.
 * @param {Record<string, BorderControlGraphic>} overrides - Configured colors.
 * @param {boolean} hoverActive - Whether the hover state is active.
 * @returns {BorderControlGraphic | undefined}
 */
function selectDispositionGraphic(token, overrides, hoverActive) {
  if (token.controlled || (token.isOwner && !game.user?.isGM)) return overrides.CONTROLLED;
  if (!isBorderHighlighted(token, hoverActive)) return overrides.NEUTRAL;

  const dispositions = globalThis.CONST?.TOKEN_DISPOSITIONS ?? {};
  const disposition = Number.parseInt(String(token.document.disposition), 10);
  if (token.actor?.hasPlayerOwner) return overrides.PARTY;
  if (disposition === dispositions.FRIENDLY) return overrides.FRIENDLY;
  if (disposition === dispositions.NEUTRAL) return overrides.NEUTRAL;
  if (disposition === dispositions.HOSTILE) return overrides.HOSTILE;
  if (disposition === dispositions.SECRET) return token.isOwner ? overrides.SECRET : overrides.NEUTRAL;
  return overrides.HOSTILE;
}

/**
 * Build the template context for the token configuration tab.
 * @param {TokenDocumentView} tokenDocument - Document edited by the configuration window.
 * @returns {object}
 */
function buildTokenConfigContext(tokenDocument) {
  const flags = tokenDocument.flags?.[MODULE_ID] ?? {};
  const label = (key) => game.i18n.localize(translationKey(key));
  return {
    rootId: `${MODULE_ID}-${tokenDocument.id ?? "token"}`,
    flagPrefix: `flags.${MODULE_ID}`,
    flags: {
      disable: BORDER_FLAGS.DISABLE,
      customColorInt: BORDER_FLAGS.CUSTOM_COLOR_INT,
      customColorExt: BORDER_FLAGS.CUSTOM_COLOR_EXT,
    },
    values: {
      disable: Boolean(flags[BORDER_FLAGS.DISABLE]),
      customColorInt: normalizeHexColor(flags[BORDER_FLAGS.CUSTOM_COLOR_INT], "#000000"),
      customColorExt: normalizeHexColor(flags[BORDER_FLAGS.CUSTOM_COLOR_EXT], "#000000"),
    },
    labels: {
      intro: label("TokenConfig.Intro"),
      sectionBorder: label("TokenConfig.SectionBorder"),
      sectionColors: label("TokenConfig.SectionColors"),
      disable: label("Labels.DisableBorder"),
      disableHint: label("TokenConfig.DisableHint"),
      customColorInt: label("Labels.CustomColorInt"),
      customColorIntHint: label("TokenConfig.CustomColorIntHint"),
      customColorExt: label("Labels.CustomColorExt"),
      customColorExtHint: label("TokenConfig.CustomColorExtHint"),
    },
  };
}

/**
 * Find the tab navigation element of a rendered application form.
 * @param {HTMLElement | null} form - Rendered form element.
 * @returns {HTMLElement | null}
 */
function findTabNavigation(form) {
  if (!form) return null;
  return (
    form.querySelector('nav.sheet-tabs[data-group="main"]') ??
    form.querySelector('nav.tabs[data-group="main"]') ??
    form.querySelector("nav.tabs") ??
    form.querySelector("nav[data-group]") ??
    form.querySelector("nav")
  );
}

/**
 * Draw the borders configured by this module and expose its token controls.
 */
export class BorderFrame {
  /** Disposition colors resolved from the settings, keyed by disposition name. */
  static defaultColors = null;

  /** Disposition keys available in {@link BorderFrame.defaultColors}. */
  static dispositions = [];

  /**
   * Resolve the disposition key used to pick a border color.
   * @param {TokenPlaceable} token - Token placeable.
   * @returns {string | undefined}
   */
  static dispositionKey(token) {
    const dispositionValue = Number.parseInt(String(token.document.disposition), 10);
    if (token.actor?.hasPlayerOwner && token.actor.type === "character") return "party-member";
    if (token.actor?.hasPlayerOwner) return "party-npc";
    if (dispositionValue === 1) return "friendly-npc";
    if (dispositionValue === 0) return "neutral-npc";
    if (dispositionValue === -1) return "hostile-npc";
    return undefined;
  }

  /**
   * Read the configured colors once the settings are available.
   * @returns {void}
   */
  static onInit() {
    const color = (key) => readBorderSetting(key);
    BorderFrame.defaultColors = {
      "friendly-npc": color(BORDER_SETTING_KEYS.friendlyColor),
      "neutral-npc": color(BORDER_SETTING_KEYS.neutralColor),
      "hostile-npc": color(BORDER_SETTING_KEYS.hostileColor),
      "secret-npc": color(BORDER_SETTING_KEYS.secretColor),
      "controlled-npc": color(BORDER_SETTING_KEYS.controlledColor),
      "party-member": color(BORDER_SETTING_KEYS.partyColor),
      "party-npc": color(BORDER_SETTING_KEYS.partyColor),
    };
    BorderFrame.dispositions = Object.keys(BorderFrame.defaultColors);
  }

  /**
   * Add the Border Control tab to the token configuration window.
   * @param {object} config - Token configuration application.
   * @param {unknown} html - Rendered element or a jQuery-like wrapper.
   * @returns {Promise<void>}
   */
  static async renderTokenConfig(config, html) {
    const root = resolveRenderedElement(html) ?? resolveRenderedElement(config?.element);
    const form = root?.querySelector("form") ?? root;
    const nav = findTabNavigation(form);
    if (!form || !nav) return;
    if (nav.querySelector(`[data-tab="${MODULE_ID}"]`)) return;

    const tokenDocument = config?.document ?? config?.object?.document ?? config?.token;
    if (typeof tokenDocument?.getFlag !== "function") return;

    // The tab navigation of an ApplicationV2 sheet carries no group on the nav element,
    // so the group is read from the existing tab links; the tab switching toggles only that group.
    const group = nav.dataset.group || nav.querySelector("a[data-tab][data-group]")?.dataset.group || "main";
    const link = document.createElement("a");
    link.className = "item";
    link.dataset.action = "tab";
    link.dataset.tab = MODULE_ID;
    link.dataset.group = group;
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-border-style";
    // The core tab icons are inert, so a click on the icon still targets the tab link and opens the tab.
    icon.setAttribute("inert", "");
    link.append(icon, document.createTextNode(` ${game.i18n.localize(translationKey("Labels.BorderControl"))}`));
    nav.append(link);

    const panel = document.createElement("section");
    panel.className = "tab";
    panel.dataset.tab = MODULE_ID;
    panel.dataset.group = group;
    panel.innerHTML = await foundry.applications.handlebars.renderTemplate(
      `${MODULE_PATH}/templates/token-config.hbs`,
      buildTokenConfigContext(tokenDocument),
    );
    // A previous render can leave its panel in place, because the sheet replaces only its own parts,
    // so the stale panel is removed before the fresh one is inserted.
    for (const stale of form.querySelectorAll(`.tab[data-tab="${MODULE_ID}"]`)) stale.remove();
    const footer = form.querySelector("footer");
    if (footer) footer.before(panel);
    else form.append(panel);
  }

  /**
   * Add the border toggle button to the token HUD.
   * @param {object} app - Token HUD application.
   * @param {unknown} html - Rendered element or a jQuery-like wrapper.
   * @returns {void}
   */
  static addBorderToggle(app, html) {
    if (!game.user?.isGM) return;
    if (!readBorderSetting(BORDER_SETTING_KEYS.hudEnable)) return;

    const tokenDocument = app?.document ?? app?.object?.document;
    const root = resolveRenderedElement(html) ?? resolveRenderedElement(app?.element);
    if (typeof tokenDocument?.getFlag !== "function" || !root) return;

    const requested = String(readBorderSetting(BORDER_SETTING_KEYS.hudColumn) ?? "Right").toLowerCase();
    const column = requested === "left" ? "left" : "right";
    const container =
      root.querySelector(`.col.${column}`) ??
      root.querySelector(`.${column}.col`) ??
      root.querySelector(".col.right") ??
      root.querySelector(".col.left");
    if (!container) return;
    if (container.querySelector(".border-frame-toggle")) return;

    const disabled = Boolean(tokenDocument.getFlag(MODULE_ID, BORDER_FLAGS.DISABLE));
    // The core HUD controls are buttons: keep the same element so the control is focusable and labelled.
    const button = document.createElement("button");
    button.type = "button";
    button.className = `control-icon border-frame-toggle${disabled ? " active" : ""}`;
    button.setAttribute("aria-label", game.i18n.localize(translationKey("Labels.ToggleBorder")));
    button.dataset.tooltip = "";
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-border-style";
    icon.setAttribute("inert", "");
    button.append(icon);
    button.addEventListener("click", (event) => {
      void BorderFrame.toggleBorder(tokenDocument, event);
    });
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      void BorderFrame.toggleCustomBorder(tokenDocument);
    });

    const edge = String(readBorderSetting(BORDER_SETTING_KEYS.hudTopBottom) ?? "Bottom").toLowerCase();
    if (edge === "top") container.prepend(button);
    else container.append(button);
  }

  /**
   * Toggle the border of every controlled token.
   * @param {TokenDocumentView} tokenDocument - Document of the token that opened the HUD.
   * @param {Event} [event] - Click event of the HUD button.
   * @returns {Promise<void>}
   */
  static async toggleBorder(tokenDocument, event) {
    const disabled = Boolean(tokenDocument?.getFlag?.(MODULE_ID, BORDER_FLAGS.DISABLE));
    for (const token of globalThis.canvas?.tokens?.controlled ?? []) {
      try {
        await token.document.setFlag(MODULE_ID, BORDER_FLAGS.DISABLE, !disabled);
        token.refresh();
      } catch (error) {
        reportError("Toggling the token border", error);
      }
    }
    event?.currentTarget?.classList?.toggle("active", !disabled);
  }

  /**
   * Ask for the custom border colors and apply them to the controlled tokens.
   * @param {TokenDocumentView} tokenDocument - Document of the token that opened the HUD.
   * @returns {Promise<void>}
   */
  static async toggleCustomBorder(tokenDocument) {
    const flags = tokenDocument?.flags?.[MODULE_ID] ?? {};
    const label = (key) => foundry.utils.escapeHTML(game.i18n.localize(translationKey(key)));
    const rootId = `${MODULE_ID}-hud`;
    const content = `
      <div class="border-frame border-frame-dialog">
        <p class="hint">${label("Hud.CustomColorHint")}</p>
        <div class="form-group slim">
          <label for="${rootId}-int">${label("Labels.CustomColorInt")}</label>
          <div class="form-fields">
            <input id="${rootId}-int" type="color" name="customColorInt"
              value="${normalizeHexColor(flags[BORDER_FLAGS.CUSTOM_COLOR_INT], "#000000")}">
          </div>
          <p class="hint">${label("TokenConfig.CustomColorIntHint")}</p>
        </div>
        <div class="form-group slim">
          <label for="${rootId}-ext">${label("Labels.CustomColorExt")}</label>
          <div class="form-fields">
            <input id="${rootId}-ext" type="color" name="customColorExt"
              value="${normalizeHexColor(flags[BORDER_FLAGS.CUSTOM_COLOR_EXT], "#000000")}">
          </div>
          <p class="hint">${label("TokenConfig.CustomColorExtHint")}</p>
        </div>
      </div>`;

    await new foundry.applications.api.DialogV2({
      classes: ["dialog", MODULE_ID],
      window: { title: game.i18n.localize(translationKey("Labels.ChooseCustomColor")) },
      content,
      modal: true,
      buttons: [
        {
          action: "cancel",
          icon: "fa-solid fa-xmark",
          label: game.i18n.localize(translationKey("Labels.DoNothing")),
        },
        {
          action: "apply",
          icon: "fa-solid fa-check",
          label: game.i18n.localize(translationKey("Labels.ApplyCustomColor")),
          default: true,
          callback: (event, button, dialog) => BorderFrame.applyCustomBorder(dialog.element),
        },
      ],
    }).render({ force: true });
  }

  /**
   * Store the custom border colors read from the dialog on the controlled tokens.
   * @param {HTMLElement} element - Rendered dialog element.
   * @returns {Promise<void>}
   */
  static async applyCustomBorder(element) {
    const read = (name) => element?.querySelector(`[name="${name}"]`)?.value;
    const updates = {
      [`flags.${MODULE_ID}.${BORDER_FLAGS.CUSTOM_COLOR_INT}`]: normalizeHexColor(read("customColorInt"), "#000000"),
      [`flags.${MODULE_ID}.${BORDER_FLAGS.CUSTOM_COLOR_EXT}`]: normalizeHexColor(read("customColorExt"), "#000000"),
    };
    for (const token of globalThis.canvas?.tokens?.controlled ?? []) {
      try {
        await token.document.update(updates);
        token.refresh();
      } catch (error) {
        reportError("Applying the custom border colors", error);
      }
    }
  }

  /**
   * Collect the configured colors and the token flag overrides.
   * @param {TokenPlaceable} token - Token placeable.
   * @returns {Record<string, BorderControlGraphic>}
   */
  static retrieveListBorderControl(token) {
    const colorFrom = readBorderSetting(BORDER_SETTING_KEYS.colorFrom);
    const overrides = {};
    for (const [key, inner, outer] of DISPOSITION_COLOR_SETTINGS) {
      overrides[key] = createGraphic(readBorderSetting(inner), readBorderSetting(outer));
    }
    if (colorFrom === "actor-folder-color") {
      const folder = token.actor?.folder;
      overrides.ACTOR_FOLDER_COLOR = createGraphic(
        folder?.color,
        readBorderSetting(BORDER_SETTING_KEYS.actorFolderColorEx),
        folder?.icon,
      );
      overrides.CUSTOM_DISPOSITION = createGraphic(
        folder?.color,
        readBorderSetting(BORDER_SETTING_KEYS.customDispositionColorEx),
      );
    }

    const customInt = token.document?.getFlag?.(MODULE_ID, BORDER_FLAGS.CUSTOM_COLOR_INT);
    if (customInt && customInt !== "#000000") {
      return {
        CUSTOM_DISPOSITION_BY_FLAG: createGraphic(
          customInt,
          token.document.getFlag(MODULE_ID, BORDER_FLAGS.CUSTOM_COLOR_EXT) || "#000000",
        ),
      };
    }
    return overrides;
  }

  /**
   * Check whether this module draws the border of a token.
   * @param {TokenPlaceable} token - Token placeable.
   * @returns {boolean}
   */
  static isBorderActive(token) {
    const removeBorders = String(readBorderSetting(BORDER_SETTING_KEYS.removeBorders) ?? "0");
    if (removeBorders === "2") return false;
    if (removeBorders === "1" && !token.isOwner) return false;
    return !token.document?.getFlag?.(MODULE_ID, BORDER_FLAGS.DISABLE);
  }

  /**
   * Select the border colors of a token from the current settings and token flags.
   * @param {TokenPlaceable} token - Token placeable.
   * @param {boolean} [hoverActive] - Whether the hover state is active. Defaults to the token hover state.
   * @returns {BorderControlGraphic | undefined}
   */
  static selectBorderGraphic(token, hoverActive = Boolean(token?.hover)) {
    const overrides = BorderFrame.retrieveListBorderControl(token);
    const custom = overrides.CUSTOM_DISPOSITION_BY_FLAG ?? null;
    if (custom) return custom;
    if (readBorderSetting(BORDER_SETTING_KEYS.colorFrom) === "actor-folder-color") {
      return isBorderHighlighted(token, hoverActive) ? overrides.ACTOR_FOLDER_COLOR : overrides.NEUTRAL;
    }
    return selectDispositionGraphic(token, overrides, hoverActive);
  }

  /**
   * Redraw the border of one token. Registered as an override of the core border refresh.
   * A hidden token keeps the border at the configured hidden token opacity so the border fades together with the token.
   * The path is drawn even while the token is not visible, as the core does, so the border is already in place
   * when the token becomes visible again, for example after the token configuration preview is closed.
   * @returns {void}
   */
  static newBorder() {
    const token = this;
    if (!token?.border) return;
    if (!BorderFrame.defaultColors) BorderFrame.onInit();

    token.border.clear();
    token.border.position.set(0, 0);
    token.border.alpha = token.document?.hidden ? hiddenBorderAlpha() : 1;
    BorderFrame.stackBorder(token);
    if (!BorderFrame.isBorderActive(token)) return;
    // A Dynamic Token Ring draws the border itself and receives the module color through getRingColors().
    if (isDynamicRingActive(token)) {
      if (wrapRingColors(token)) token.ring?.configureVisuals?.();
      return;
    }

    const graphic = BorderFrame.selectBorderGraphic(token);
    if (!graphic) return;

    const geometry = resolveBorderGeometry(token);
    const { shape, innerWidth } = buildBorderShape(token, geometry);
    strokeBorderShape(token.border, shape, {
      width: geometry.thickness * geometry.gridScale,
      color: graphic.EX,
      alignment: 0.75,
    });
    strokeBorderShape(token.border, shape, { width: innerWidth, color: graphic.INT, alignment: 1 });
  }

  /**
   * Keep the border above the sibling border containers of the same token.
   * The core keeps the border behind every other token child, so a module that draws its own frame
   * inside the token, such as token-factions, covers the border. The hover highlight set by the core
   * is preserved, because it already draws the border above every child. The border is also moved
   * back before the token bars, because the highlight sort leaves it at the end of the children.
   * @param {TokenPlaceable} token - Token placeable.
   * @returns {void}
   */
  static stackBorder(token) {
    const border = token?.border;
    if (!border) return;
    if (border.zIndex === Infinity) return;
    border.zIndex = BORDER_STACK_Z_INDEX;
    const children = token.children;
    const anchor = token.bars ?? token.nameplate ?? null;
    const borderIndex = children?.indexOf(border) ?? -1;
    const anchorIndex = anchor ? children.indexOf(anchor) : -1;
    if (borderIndex < 0 || anchorIndex < 0 || borderIndex < anchorIndex) return;
    token.setChildIndex(border, anchorIndex);
  }

  /**
   * Show the border of a token that is neither controlled nor hovered when the permanent border setting is active.
   * The core hides the border unless the token is controlled or hovered, so the module shows it on every token
   * as if it were hovered. The secret token rule, the hidden token opacity and the Dynamic Token Ring ownership
   * of the border stay unchanged.
   * @param {TokenPlaceable} token - Token placeable.
   * @returns {void}
   */
  static applyPermanentBorder(token) {
    const border = token?.border;
    if (!border) return;
    if (!readBorderSetting(BORDER_SETTING_KEYS.permanentBorder)) return;
    if (token.document?.isSecret) return;
    if (!BorderFrame.isBorderActive(token)) return;
    if (isDynamicRingActive(token)) return;
    border.visible = true;
  }

  /**
   * Re-apply the border stacking and the permanent border visibility after the core state refresh,
   * which resets the border z-index and hides the border of tokens that are not controlled or hovered.
   * Registered as a wrapper of the core state refresh.
   * @param {() => void} [wrapped] - Original core state refresh supplied by the wrapper.
   * @returns {unknown} Result of the core state refresh.
   */
  static newBorderState(wrapped) {
    const token = this;
    const result = typeof wrapped === "function" ? wrapped.call(token) : undefined;
    BorderFrame.applyPermanentBorder(token);
    BorderFrame.stackBorder(token);
    return result;
  }

  /**
   * Return the border color used by the core token rendering. Registered as a wrapper of the core color
   * lookup, so the original lookup always runs, as libWrapper requires, and the module color replaces its
   * result only when this module draws the border.
   * @param {(...args: unknown[]) => number} [wrapped] - Original core border color lookup supplied by the wrapper.
   * @returns {number} Hex color used to depict the border.
   */
  static newBorderColor(wrapped) {
    const token = this;
    if (!BorderFrame.defaultColors) BorderFrame.onInit();
    const original =
      typeof wrapped === "function" ? wrapped.call(token) : dispositionColorNumber("NEUTRAL", FALLBACK_COLOR);
    if (!BorderFrame.isBorderActive(token)) return original;
    return BorderFrame.selectBorderGraphic(token)?.INT ?? original;
  }

  /**
   * Return the ring colors used by the core Dynamic Token Ring. Registered as a wrapper of the core ring
   * color hook, so the other module overrides and the core defaults stay in the result.
   * @param {() => object} [wrapped] - Original ring color lookup supplied by the wrapper.
   * @returns {object} Ring colors merged over the original lookup.
   */
  static newRingColors(wrapped) {
    const token = this;
    const original = typeof wrapped === "function" ? wrapped.call(token) : {};
    const colors = original && typeof original === "object" ? original : {};
    if (!BorderFrame.isBorderActive(token)) return colors;
    if (!isDynamicRingActive(token)) return colors;
    const ring = createRingColor(BorderFrame.selectBorderGraphic(token)?.INT);
    if (!ring) return colors;
    return { ...colors, ring };
  }

  /**
   * Redraw every border after a setting change.
   * The core state refresh is requested again, so a change of the permanent border setting also updates
   * the visibility of the borders that are not controlled or hovered.
   * @returns {void}
   */
  static refreshTokens() {
    for (const token of globalThis.canvas?.tokens?.placeables ?? []) {
      if (!token?.border) continue;
      try {
        BorderFrame.newBorder.call(token);
        token.renderFlags?.set?.({ refreshState: true });
      } catch (error) {
        reportError("Redrawing the token borders", error, { notify: false });
      }
    }
  }

  /**
   * Keep the pointer cursor away from tokens the user cannot control.
   * @param {TokenDocumentView} tokenDocument - Newly created token document.
   * @returns {void}
   */
  static onTokenCreated(tokenDocument) {
    const token = globalThis.canvas?.tokens?.get?.(tokenDocument?.id);
    if (token && !token.isOwner) token.cursor = "default";
  }

  /**
   * Redraw the border of a token whose hidden state or module flags changed, so the border opacity
   * and the token overrides follow the document. Foundry 14 refreshes the border only when the hidden
   * state changes, so a flag update from the token configuration sheet needs this redraw.
   * @param {TokenDocumentView} tokenDocument - Updated token document.
   * @param {object} [changes] - Differential update data.
   * @returns {void}
   */
  static onTokenUpdated(tokenDocument, changes) {
    if (!changes || !("hidden" in changes || "flags" in changes)) return;
    const token = globalThis.canvas?.tokens?.get?.(tokenDocument?.id);
    if (!token?.border) return;
    try {
      BorderFrame.newBorder.call(token);
    } catch (error) {
      reportError("Redrawing the token border", error, { notify: false });
    }
  }
}
