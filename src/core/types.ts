/** A palette entry is a CSS colour, or a colour with its own opacity (0 to 1). */
export type PaletteEntry = string | { color: string; alpha?: number };

export interface PointerOptions {
  /** Distance in pixels within which the cursor pushes dots away. */
  radius: number;
  /** Strength of the push at the cursor itself. */
  strength: number;
  /** Sideways swirl added to the push (0 = straight away from the cursor). */
  swirl: number;
}

export interface RippleOptions {
  /** How fast a ripple's ring grows, in pixels per millisecond. */
  speed: number;
  /** Half-width in pixels of the ring that pushes dots. */
  band: number;
  /** Strength of the push at the ring's start. */
  strength: number;
  /** Fraction of strength kept each 60 Hz frame (lower = fades faster). */
  decay: number;
  /** Most ripples alive at once; extra clicks drop the oldest. */
  max: number;
}

export interface DensityOptions {
  /** Dot count when the canvas is narrower than `breakpoint`. */
  small: number;
  /** Dot count otherwise. */
  large: number;
  /** Width in pixels that separates small from large. */
  breakpoint: number;
}

export type PointerTarget = "parent" | "window" | HTMLElement;
export type ReducedMotionMode = "auto" | "static" | "ignore";

/** Options a user may pass. Everything is optional. */
export interface FieldOptions {
  palette?: PaletteEntry[];
  density?: Partial<DensityOptions>;
  /** Share (0 to 1) of dots that orbit in the ring; the rest drift around the canvas. */
  ringShare?: number;
  /** How strongly dots are pulled back to their place (per 60 Hz frame). */
  spring?: number;
  /** Share of speed kept each 60 Hz frame (0 to 1, lower = settles faster). */
  damping?: number;
  /** Pass `false` to turn cursor interaction off. */
  pointer?: Partial<PointerOptions> | false;
  /** Pass `false` to turn click ripples off. */
  ripples?: Partial<RippleOptions> | false;
  /** Highest device pixel ratio used for drawing. */
  maxDpr?: number;
  pointerTarget?: PointerTarget;
  reducedMotion?: ReducedMotionMode;
  pauseWhenHidden?: boolean;
  /** A fixed number gives the same layout every time. */
  seed?: number;
}

/** Options after defaults and validation. */
export interface ResolvedOptions {
  palette: PaletteEntry[];
  density: DensityOptions;
  ringShare: number;
  spring: number;
  damping: number;
  pointer: PointerOptions | false;
  ripples: RippleOptions | false;
  maxDpr: number;
  pointerTarget: PointerTarget;
  reducedMotion: ReducedMotionMode;
  pauseWhenHidden: boolean;
  seed: number | undefined;
}

export interface Particle {
  /** Starting angle on the ring, in radians. */
  baseAngle: number;
  baseRadiusX: number;
  baseRadiusY: number;
  /** Home position for dots that drift instead of orbiting. */
  ambientX: number;
  ambientY: number;
  isRing: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  phase: number;
  speed: number;
  /** False until the first step, which puts the dot on its target instead of animating from the centre. */
  placed: boolean;
}

export interface Ripple {
  x: number;
  y: number;
  radius: number;
  strength: number;
}

export interface PointerState {
  x: number;
  y: number;
  active: boolean;
}

export interface FieldState {
  width: number;
  height: number;
  particles: Particle[];
  ripples: Ripple[];
}
