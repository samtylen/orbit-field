import type { FieldOptions } from "orbit-field";

export const OPTION_KEYS = [
  "palette",
  "density",
  "ringShare",
  "spring",
  "damping",
  "pointer",
  "ripples",
  "maxDpr",
  "pointerTarget",
  "reducedMotion",
  "pauseWhenHidden",
  "seed",
] as const satisfies ReadonlyArray<keyof FieldOptions>;

/** Keeps only options that are actually set, so "not passed" and "undefined" count as the same thing. */
export function definedOptions(options: FieldOptions): FieldOptions {
  const out: Record<string, unknown> = {};
  for (const key of OPTION_KEYS) {
    const value = options[key];
    if (value !== undefined) out[key] = value;
  }
  return out as FieldOptions;
}

/** Deep comparison for plain data (arrays and objects). Elements and anything else are compared by identity. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (!Array.isArray(a) && (Object.getPrototypeOf(a) !== Object.prototype || Object.getPrototypeOf(b) !== Object.prototype)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const key of ka) {
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) return false;
  }
  return true;
}

/** A patch that makes a field match `next` exactly: every option not in `next` is explicitly reset to its default. */
export function replacePatch(next: FieldOptions): FieldOptions {
  const patch: Record<string, unknown> = {};
  for (const key of OPTION_KEYS) patch[key] = next[key];
  return patch as FieldOptions;
}
