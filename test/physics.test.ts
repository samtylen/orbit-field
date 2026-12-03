import { describe, expect, it } from "vitest";
import { MAX_DT_MS, REFERENCE_FRAME_MS, addRipple, step, targetFor } from "../src/core/physics";
import { resolveOptions } from "../src/core/options";
import type { FieldState } from "../src/core/types";
import { atRest, dot, field, params } from "./helpers";

const FRAME = REFERENCE_FRAME_MS;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const clone = (s: FieldState): FieldState => JSON.parse(JSON.stringify(s));

describe("first step", () => {
  it("puts a dot on its target instead of animating in from the centre", () => {
    const p = dot({ placed: false, x: 400, y: 276, ambientX: 100, ambientY: 100 });
    step(field([p]), FRAME, 0, params, null);
    expect(p.placed).toBe(true);
    expect(p.x).toBeCloseTo(100, 6);
    expect(p.y).toBeCloseTo(120, 6);
  });
});

describe("spring", () => {
  it("settles on a fixed target", () => {
    const p = dot({ x: 100, y: 100, ambientX: 400, ambientY: 300 }); // target (400, 320)
    const s = field([p]);
    for (let i = 0; i < 300; i++) step(s, FRAME, 0, params, null);
    expect(dist(p, { x: 400, y: 320 })).toBeLessThan(0.1);
    expect(Math.hypot(p.vx, p.vy)).toBeLessThan(0.01);
  });

  it("is springy: it swings past the target by about 29% of the distance (the original look), then settles", () => {
    // Only x has to travel: 300 px from 100 to 400.
    const p = dot({ x: 100, y: 320 });
    const s = field([p]);
    let peak = p.x;
    for (let i = 0; i < 400; i++) {
      step(s, FRAME, 0, params, null);
      peak = Math.max(peak, p.x);
    }
    const overshoot = (peak - 400) / 300;
    expect(overshoot).toBeGreaterThan(0.26);
    expect(overshoot).toBeLessThan(0.32);
    expect(Math.abs(p.x - 400)).toBeLessThan(0.01);
  });

  it("does not swing at all when damped harder", () => {
    const p = dot({ x: 100, y: 320 });
    const s = field([p]);
    const stiff = resolveOptions({ damping: 0.7 });
    let peak = p.x;
    for (let i = 0; i < 400; i++) {
      step(s, FRAME, 0, stiff, null);
      peak = Math.max(peak, p.x);
    }
    expect((peak - 400) / 300).toBeLessThan(0.01);
  });
});

describe("targets", () => {
  it("ring dots orbit: the target moves over time and stays near the ring", () => {
    const p = dot({ isRing: true, speed: 0.0003, baseRadiusX: 200, baseRadiusY: 100 });
    const a = targetFor(p, 0, 800, 600);
    const b = targetFor(p, 2000, 800, 600);
    expect(dist(a, b)).toBeGreaterThan(10);
    for (let t = 0; t < 20000; t += 700) {
      const q = targetFor(p, t, 800, 600);
      expect(Math.abs(q.x - 400)).toBeLessThan(200 + 14 + 1e-6);
      expect(Math.abs(q.y - 264)).toBeLessThan(100 + 9 + 6 + 1e-6);
    }
  });

  it("drifting dots stay within a small distance of their home spot", () => {
    const p = dot({ isRing: false, ambientX: 300, ambientY: 200, phase: 1.3 });
    for (let t = 0; t < 30000; t += 500) {
      const q = targetFor(p, t, 800, 600);
      expect(Math.abs(q.x - 300)).toBeLessThanOrEqual(26 + 1e-9);
      expect(Math.abs(q.y - 200)).toBeLessThanOrEqual(20 + 1e-9);
    }
  });
});

describe("cursor", () => {
  const cursor = { x: 400, y: 300, active: true };

  it("pushes dots away, more strongly the closer they are, and not at all beyond its radius", () => {
    const near = atRest(430, 300); // 30 px away
    const mid = atRest(500, 300); // 100 px away
    const far = atRest(700, 300); // 300 px away, beyond the 155 px radius
    const s = field([near, mid, far]);
    step(s, FRAME, 0, params, cursor);
    const moved = (p: typeof near, ox: number) => p.x - ox;
    expect(moved(near, 430)).toBeGreaterThan(moved(mid, 500));
    expect(moved(mid, 500)).toBeGreaterThan(0);
    expect(Math.abs(moved(far, 700))).toBeLessThan(1e-9);
  });

  it("pushes straight away from the cursor when swirl is 0, sideways too when it is not", () => {
    const flat = resolveOptions({ pointer: { swirl: 0 } });
    const a = atRest(450, 300);
    step(field([a]), FRAME, 0, flat, cursor);
    expect(Math.abs(a.y - 300)).toBeLessThan(1e-9);
    expect(a.x).toBeGreaterThan(450);

    const b = atRest(450, 300);
    step(field([b]), FRAME, 0, params, cursor);
    expect(Math.abs(b.y - 300)).toBeGreaterThan(1e-6);
  });

  it("does nothing when the cursor is inactive, missing, or turned off", () => {
    for (const [p, c] of [
      [params, { x: 400, y: 300, active: false }],
      [params, null],
      [resolveOptions({ pointer: false }), cursor],
    ] as const) {
      const d = atRest(430, 300);
      step(field([d]), FRAME, 0, p, c);
      expect(d.x).toBeCloseTo(430, 9);
      expect(d.y).toBeCloseTo(300, 9);
    }
  });
});

describe("ripples", () => {
  it("grow, fade, and are removed once they are too faint", () => {
    const s = field([]);
    addRipple(s, 100, 100, 12);
    const r = s.ripples[0]!;
    step(s, FRAME, 0, params, null);
    expect(r.radius).toBeCloseTo(10 + FRAME * 0.42, 6);
    expect(r.strength).toBeCloseTo(0.96, 6);
    for (let i = 0; i < 200 && s.ripples.length > 0; i++) step(s, FRAME, 0, params, null);
    expect(s.ripples).toHaveLength(0);
  });

  it("fade over the same real time at any frame rate", () => {
    const at = (hz: number) => {
      const s = field([]);
      addRipple(s, 0, 0, 12);
      const dt = 1000 / hz;
      for (let i = 0; i < Math.round(500 / dt); i++) step(s, dt, 0, params, null);
      return s.ripples[0]?.strength ?? 0;
    };
    expect(at(120)).toBeCloseTo(at(60), 3);
    expect(at(144)).toBeCloseTo(at(60), 3);
  });

  it("push dots on their ring outward", () => {
    const p = atRest(412, 300); // 12 px from a new ripple of radius 10
    const s = field([p]);
    addRipple(s, 400, 300, 12);
    step(s, FRAME, 0, params, null);
    expect(p.x).toBeGreaterThan(412);
  });

  it("never exceed the maximum; the oldest is dropped first", () => {
    const s = field([]);
    for (let i = 0; i < 20; i++) addRipple(s, i, 0, 5);
    expect(s.ripples).toHaveLength(5);
    expect(s.ripples.map((r) => r.x)).toEqual([15, 16, 17, 18, 19]);
  });

  it("are ignored and cleared when turned off", () => {
    const p = atRest(412, 300);
    const s = field([p]);
    addRipple(s, 400, 300, 12);
    step(s, FRAME, 0, resolveOptions({ ripples: false }), null);
    expect(s.ripples).toHaveLength(0);
    expect(p.x).toBeCloseTo(412, 9);
  });
});

describe("time step", () => {
  it("gives the same motion on 60 Hz and 120 Hz screens: same resting place, same path within about 1.5%", () => {
    const run = (hz: number) => {
      const p = dot({ x: 100, y: 100 }); // target (400, 320): 300 px to travel in x
      const s = field([p]);
      const dt = 1000 / hz;
      const out: Record<number, number> = {};
      let end = 0;
      const n = Math.round(2000 / dt);
      for (let i = 1; i <= n; i++) {
        step(s, dt, 0, params, null);
        const t = Math.round(i * dt);
        if (t === 250 || t === 500 || t === 1000) out[t] = p.x;
        end = p.x;
      }
      return { at: out, end };
    };
    const a = run(60);
    for (const hz of [120, 144]) {
      const b = run(hz);
      expect(Math.abs(b.end - a.end)).toBeLessThan(0.1);
      for (const t of [250, 500, 1000]) expect(Math.abs((b.at[t] as number) - (a.at[t] as number))).toBeLessThan(300 * 0.015);
    }
  });

  it("stays reasonably close even at 30 Hz (within 5% of the distance travelled)", () => {
    const run = (hz: number) => {
      const p = dot({ x: 100, y: 100 });
      const s = field([p]);
      const dt = 1000 / hz;
      let mid = 0;
      for (let i = 1; i <= Math.round(1000 / dt); i++) {
        step(s, dt, 0, params, null);
        if (Math.round(i * dt) === 500) mid = p.x;
      }
      return mid;
    };
    expect(Math.abs(run(30) - run(120))).toBeLessThan(300 * 0.05);
  });

  it("uses at most MAX_DT_MS per call, so a long pause does not make dots jump", () => {
    const a = field([dot({ x: 100, y: 100 })]);
    const b = clone(a);
    step(a, 5000, 0, params, null);
    step(b, MAX_DT_MS, 0, params, null);
    expect(a.particles[0]?.x).toBeCloseTo(b.particles[0]!.x, 12);
  });

  it("does nothing for a zero, negative or invalid time step", () => {
    for (const dt of [0, -16, Number.NaN]) {
      const s = field([dot({ x: 100, y: 100, placed: false })]);
      const before = clone(s);
      step(s, dt, 0, params, null);
      expect(s).toEqual(before);
    }
  });
});

describe("determinism", () => {
  it("gives identical results for identical inputs (no hidden randomness)", () => {
    const make = (): FieldState => {
      const s = field([dot({ x: 100, y: 100 }), dot({ isRing: true, speed: 0.0003, x: 50, y: 70 })]);
      addRipple(s, 200, 200, 12);
      return s;
    };
    const a = make();
    const b = make();
    for (let i = 0; i < 100; i++) {
      step(a, FRAME, i * FRAME, params, { x: 300, y: 250, active: true });
      step(b, FRAME, i * FRAME, params, { x: 300, y: 250, active: true });
    }
    expect(a).toEqual(b);
  });

  it("never produces NaN or infinite values over a long run with every force active", () => {
    const s = field(Array.from({ length: 50 }, (_, i) => dot({ isRing: i % 2 === 0, speed: 0.0002, phase: i, x: i * 10, y: i * 5, ambientX: i * 12, ambientY: i * 7 })));
    for (let i = 0; i < 600; i++) {
      if (i % 40 === 0) addRipple(s, (i * 7) % 800, (i * 11) % 600, 12);
      step(s, FRAME, i * FRAME, params, { x: (i * 13) % 800, y: (i * 5) % 600, active: true });
    }
    for (const p of s.particles) for (const v of [p.x, p.y, p.vx, p.vy]) expect(Number.isFinite(v)).toBe(true);
  });
});
