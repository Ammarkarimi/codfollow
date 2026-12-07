/**
 * Chart palette (validated categorical order; see globals.css for the CSS-variable version).
 * Used where CSS variables are unavailable, e.g. the standalone SVG card.
 */
export const SERIES = {
  light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
  dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"],
};

/** Sequential blue ramp, light -> dark (heatmap). */
export const SEQ_BLUE = ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"];

export const INK = {
  light: { surface: "#ffffff", plane: "#f9f9f9", primary: "#191919", secondary: "#666666", grid: "#e7e7e7", border: "rgba(11,11,11,0.10)", empty: "#efefef" },
  dark: { surface: "#191919", plane: "#0b0b0b", primary: "#efefef", secondary: "#9c9c9c", grid: "#303030", border: "rgba(255,255,255,0.10)", empty: "#262626" },
};
