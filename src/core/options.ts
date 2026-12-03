import { palettes } from "./palettes";
import type {
  DensityOptions,
  FieldOptions,
  PointerOptions,
  PointerTarget,
  ReducedMotionMode,
  ResolvedOptions,
  RippleOptions,
} from "./types";

export const DEFAULT_DENSITY: DensityOptions = { small: 180, large: 340, breakpoint: 640 };
export const DEFAULT_POINTER: PointerOptions = { radius: 155, strength: 3.5, swirl: 0.22 };
export const DEFAULT_RIPPLES: RippleOptions = { speed: 0.42, band: 48, strength: 4.8, decay: 0.96, max: 12 };

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** A finite number within [min, max], else the fallback. */
function num(v: unknown, fallback: number, min: number, max: number): number {
  return finite(v) && v >= min && v <= max ? v : fallback;
}

function whole(v: unknown, fallback: number, min: number, max: number): number {
  return finite(v) && v >= min && v <= max ? Math.round(v) : fallback;
}

function section<T extends object>(value: Partial<T> | false | undefined, defaults: T, pick: (v: Partial<T>) => T): T | false {
  if (value === false) return false;
  if (value === undefined || value === null || typeof value !== "object") return { ...defaults };
  return pick(value);
}

/** Applies defaults and replaces invalid values with safe ones, so a bad option never breaks the animation. */
export function resolveOptions(input: FieldOptions = {}): ResolvedOptions {
  const o = input ?? {};
  const palette = Array.isArray(o.palette) && o.palette.length > 0 ? o.palette : [...palettes.neutral];

  const d = o.density && typeof o.density === "object" ? o.density : {};
  const density: DensityOptions = {
    small: whole(d.small, DEFAULT_DENSITY.small, 0, 5000),
    large: whole(d.large, DEFAULT_DENSITY.large, 0, 5000),
    breakpoint: num(d.breakpoint, DEFAULT_DENSITY.breakpoint, 0, 100000),
  };

  const pointer = section<PointerOptions>(o.pointer, DEFAULT_POINTER, (v) => ({
    radius: num(v.radius, DEFAULT_POINTER.radius, 0, 10000),
    strength: num(v.strength, DEFAULT_POINTER.strength, 0, 1000),
    swirl: num(v.swirl, DEFAULT_POINTER.swirl, -10, 10),
  }));

  const ripples = section<RippleOptions>(o.ripples, DEFAULT_RIPPLES, (v) => ({
    speed: num(v.speed, DEFAULT_RIPPLES.speed, 0, 100),
    band: num(v.band, DEFAULT_RIPPLES.band, 0, 10000),
    strength: num(v.strength, DEFAULT_RIPPLES.strength, 0, 1000),
    decay: num(v.decay, DEFAULT_RIPPLES.decay, 0, 0.9999),
    max: whole(v.max, DEFAULT_RIPPLES.max, 1, 200),
  }));

  const reducedMotion: ReducedMotionMode =
    o.reducedMotion === "static" || o.reducedMotion === "ignore" || o.reducedMotion === "auto" ? o.reducedMotion : "auto";

  const pointerTarget: PointerTarget =
    o.pointerTarget === "window" || o.pointerTarget === "parent" || (typeof HTMLElement !== "undefined" && o.pointerTarget instanceof HTMLElement)
      ? o.pointerTarget
      : "parent";

  return {
    palette,
    density,
    ringShare: num(o.ringShare, 0.72, 0, 1),
    spring: num(o.spring, 0.045, 0, 1),
    damping: num(o.damping, 0.86, 0, 0.9999),
    pointer,
    ripples,
    maxDpr: num(o.maxDpr, 2, 1, 4),
    pointerTarget,
    reducedMotion,
    pauseWhenHidden: typeof o.pauseWhenHidden === "boolean" ? o.pauseWhenHidden : true,
    seed: finite(o.seed) ? o.seed : undefined,
  };
}
