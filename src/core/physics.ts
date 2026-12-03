import type { FieldState, Particle, PointerState, Ripple, ResolvedOptions } from "./types";

/** The reference frame length. Spring, damping and decay values are "per frame at 60 Hz". */
export const REFERENCE_FRAME_MS = 1000 / 60;
/** Longest time step used, so a long pause (hidden tab) does not make dots jump. */
export const MAX_DT_MS = 32;
const MIN_RIPPLE_STRENGTH = 0.03;
const scratch: { x: number; y: number } = { x: 0, y: 0 };

export type PhysicsParams = Pick<ResolvedOptions, "spring" | "damping" | "pointer" | "ripples">;

interface Point {
  x: number;
  y: number;
}

/** Writes where a dot wants to be at time `timeMs` into `out`: on its orbit around the centre, or drifting near its home spot. */
function targetInto(out: Point, p: Particle, timeMs: number, width: number, height: number): void {
  if (p.isRing) {
    const angle = p.baseAngle + timeMs * p.speed;
    const wobble = Math.sin(timeMs * 0.0008 + p.phase) * 14;
    out.x = width * 0.5 + Math.cos(angle) * (p.baseRadiusX + wobble);
    out.y = height * 0.44 + Math.sin(angle) * (p.baseRadiusY + wobble * 0.6) - Math.cos(timeMs * 0.0006 + p.phase) * 6;
  } else {
    out.x = p.ambientX + Math.sin(timeMs * 0.00035 + p.phase) * 26;
    out.y = p.ambientY + Math.cos(timeMs * 0.00042 + p.phase * 1.3) * 20;
  }
}

/** Where a dot wants to be at time `timeMs` (returns a new object; `step` itself reuses one to avoid garbage every frame). */
export function targetFor(p: Particle, timeMs: number, width: number, height: number): { x: number; y: number } {
  const out = { x: 0, y: 0 };
  targetInto(out, p, timeMs, width, height);
  return out;
}

/** Adds a ripple at the given point. If too many are alive, the oldest is dropped. */
export function addRipple(state: FieldState, x: number, y: number, max: number): void {
  state.ripples.push({ x, y, radius: 10, strength: 1 });
  while (state.ripples.length > max) state.ripples.shift();
}

/**
 * Advances the field by `dtMs` milliseconds. `timeMs` is the clock used for the orbits and drifting
 * (kept separate from `dtMs` so the motion does not depend on the frame rate).
 *
 * Changes `state` in place for speed (it allocates nothing). It does not touch the canvas, the DOM or any random numbers.
 * Because spring, damping and ripple decay are scaled by the real time step, 60 Hz and 120 Hz screens move the same way.
 */
export function step(state: FieldState, dtMs: number, timeMs: number, params: PhysicsParams, pointer: PointerState | null): void {
  if (!(dtMs > 0)) return;
  const dt = Math.min(dtMs, MAX_DT_MS);
  const k = dt / REFERENCE_FRAME_MS; // time step in "60 Hz frames"
  const { ripples, particles, width, height } = state;

  if (params.ripples) {
    const decay = Math.pow(params.ripples.decay, k);
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i] as Ripple;
      r.radius += dt * params.ripples.speed;
      r.strength *= decay;
      if (r.strength < MIN_RIPPLE_STRENGTH) ripples.splice(i, 1);
    }
  } else if (ripples.length > 0) {
    ripples.length = 0;
  }

  const damping = Math.pow(params.damping, k);
  const pointerOn = params.pointer !== false && pointer !== null && pointer.active;
  const target = scratch;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i] as Particle;
    targetInto(target, p, timeMs, width, height);
    let x = p.x;
    let y = p.y;
    let vx = p.vx;
    let vy = p.vy;
    if (!p.placed) {
      x = target.x;
      y = target.y;
      p.placed = true;
    }

    let ax = (target.x - x) * params.spring;
    let ay = (target.y - y) * params.spring;

    if (pointerOn && params.pointer && pointer) {
      const { radius, strength, swirl } = params.pointer;
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < radius * radius && distSq > 0.01) {
        const dist = Math.sqrt(distSq);
        const force = Math.pow(1 - dist / radius, 2) * strength;
        const nx = dx / dist;
        const ny = dy / dist;
        ax += nx * force - ny * force * swirl;
        ay += ny * force + nx * force * swirl;
      }
    }

    if (params.ripples) {
      for (let r = 0; r < ripples.length; r++) {
        const rip = ripples[r] as Ripple;
        const dx = x - rip.x;
        const dy = y - rip.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const band = Math.abs(dist - rip.radius);
        if (band < params.ripples.band) {
          const push = (1 - band / params.ripples.band) * rip.strength * params.ripples.strength;
          ax += (dx / dist) * push;
          ay += (dy / dist) * push;
        }
      }
    }

    vx += ax * k;
    vy += ay * k;
    vx *= damping;
    vy *= damping;
    x += vx * k;
    y += vy * k;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
  }
}
