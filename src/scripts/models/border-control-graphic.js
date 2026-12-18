/**
 * Describe the colors used to draw one token border.
 * @module
 */

import { hexColorToNumber, normalizeHexColor } from "../lib/border-utils.js";

/**
 * Hold the inner and outer colors of a border, both as hex strings and as
 * numbers ready for the PixiJS stroke style.
 */
export class BorderControlGraphic {
  /** Inner border color as a hex string. */
  INT_S = "#000000";
  /** Outer border color as a hex string. */
  EX_S = "#000000";
  /** Inner border color as a number. */
  INT = 0;
  /** Outer border color as a number. */
  EX = 0;
  /** Optional icon class describing the color source. */
  ICON = "";

  /**
   * Create a border description from authored hex strings.
   * @param {{INT_S?: string, EX_S?: string, ICON?: string}} [values] - Authored colors and icon.
   */
  constructor({ INT_S = "#000000", EX_S = "#000000", ICON = "" } = {}) {
    this.INT_S = normalizeHexColor(INT_S);
    this.EX_S = normalizeHexColor(EX_S);
    this.INT = hexColorToNumber(this.INT_S);
    this.EX = hexColorToNumber(this.EX_S);
    this.ICON = ICON ?? "";
  }
}
