import { resolveOptions } from "../src/core/options";
import type { FieldState, Particle } from "../src/core/types";

export const params = resolveOptions();

/** A plain drifting dot. At timeMs = 0 its target is exactly (ambientX, ambientY + 20). */
export function dot(over: Partial<Particle> = {}): Particle {
  return {
    baseAngle: 0,
    baseRadiusX: 200,
    baseRadiusY: 120,
    ambientX: 400,
    ambientY: 300,
    isRing: false,
    x: 400,
    y: 320,
    vx: 0,
    vy: 0,
    radius: 2,
    color: "#000000",
    alpha: 1,
    phase: 0,
    speed: 0,
    placed: true,
    ...over,
  };
}

/** A dot sitting exactly on its target (at timeMs = 0), so only outside forces move it. */
export function atRest(x: number, y: number): Particle {
  return dot({ ambientX: x, ambientY: y - 20, x, y });
}

export function field(particles: Particle[], width = 800, height = 600): FieldState {
  return { width, height, particles, ripples: [] };
}
