// Framework-free core.
export const VERSION = "0.1.0";

export { createField } from "./core/createField";
export type { Field } from "./core/createField";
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
