import type { PaletteEntry } from "./types";

/** Ready-made palettes. */
export const palettes = {
  /** Default: greys with one blue accent. */
  neutral: [
    "#475569",
    "#64748B",
    { color: "#94A3B8", alpha: 0.5 },
    { color: "#CBD5E1", alpha: 0.5 },
    "#3B82F6",
  ] as PaletteEntry[],
  /** The look of the original kwekubuilds.com hero: blue, red, yellow, green and two soft greys. */
  multicolor: [
    "#4285F4",
    "#4285F4",
    "#EA4335",
    "#FBBC05",
    "#34A853",
    { color: "#9AA0A6", alpha: 0.46 },
    { color: "#BDC1C6", alpha: 0.46 },
    "#8AB4F8",
  ] as PaletteEntry[],
} as const;
