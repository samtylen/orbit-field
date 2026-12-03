// Framework-free core. The canvas wrapper (createField) arrives in the next milestone.
export const VERSION = "0.0.0";

export { palettes } from "./core/palettes";
export { resolveOptions } from "./core/options";
export { createParticles, particleCount } from "./core/particles";
export { step, addRipple, targetFor, REFERENCE_FRAME_MS, MAX_DT_MS } from "./core/physics";
export { createRng } from "./core/random";
export type {
  DensityOptions,
  FieldOptions,
  FieldState,
  PaletteEntry,
  Particle,
  PointerOptions,
  PointerState,
  PointerTarget,
  ReducedMotionMode,
  ResolvedOptions,
  Ripple,
  RippleOptions,
} from "./core/types";
