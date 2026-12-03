import { describe, expect, it } from "vitest";
import { createParticles, particleCount } from "../src/core/particles";
import { createRng } from "../src/core/random";
import { resolveOptions } from "../src/core/options";

const opts = resolveOptions();
const make = (w: number, h: number, o = opts, seed = 1) => createParticles(w, h, o, createRng(seed));

describe("particleCount", () => {
  it("uses the small count below the breakpoint and the large count from it up", () => {
    expect(particleCount(639, opts)).toBe(180);
    expect(particleCount(640, opts)).toBe(340);
    expect(particleCount(1200, opts)).toBe(340);
  });
  it("follows custom density", () => {
    const o = resolveOptions({ density: { small: 10, large: 20, breakpoint: 100 } });
    expect(particleCount(99, o)).toBe(10);
    expect(particleCount(100, o)).toBe(20);
  });
});

describe("createParticles", () => {
  it("creates the right number of dots, none placed yet", () => {
    const list = make(1000, 600);
    expect(list).toHaveLength(340);
    expect(list.every((p) => p.placed === false)).toBe(true);
  });

  it("puts about ringShare of the dots in the ring", () => {
    const list = make(1000, 600);
    expect(list.filter((p) => p.isRing)).toHaveLength(Math.ceil(340 * 0.72));
  });

  it("handles the extremes of ringShare", () => {
    const none = make(1000, 600, resolveOptions({ ringShare: 0 }));
    expect(none.some((p) => p.isRing)).toBe(false);
    expect(none.every((p) => Number.isFinite(p.baseAngle))).toBe(true);
    const all = make(1000, 600, resolveOptions({ ringShare: 1 }));
    expect(all.every((p) => p.isRing)).toBe(true);
  });

  it("keeps ring radii between half of and the full ring size (capped for very wide canvases)", () => {
    for (const [w, h] of [[800, 500], [3000, 2000]] as const) {
      const maxX = Math.min(w * 0.47, 590);
      const maxY = Math.min(h * 0.43, 310);
      for (const p of make(w, h)) {
        expect(p.baseRadiusX).toBeGreaterThanOrEqual(maxX * 0.5 - 1e-9);
        expect(p.baseRadiusX).toBeLessThanOrEqual(maxX + 1e-9);
        expect(p.baseRadiusY).toBeGreaterThanOrEqual(maxY * 0.5 - 1e-9);
        expect(p.baseRadiusY).toBeLessThanOrEqual(maxY + 1e-9);
      }
    }
  });

  it("scatters drifting dots inside the canvas", () => {
    for (const p of make(900, 400)) {
      expect(p.ambientX).toBeGreaterThanOrEqual(0);
      expect(p.ambientX).toBeLessThanOrEqual(900);
      expect(p.ambientY).toBeGreaterThanOrEqual(0);
      expect(p.ambientY).toBeLessThanOrEqual(400);
    }
  });

  it("uses only palette colours, and each entry's own opacity", () => {
    const o = resolveOptions({ palette: ["#111111", { color: "#222222", alpha: 0.3 }, { color: "#333333", alpha: 5 }] });
    const list = make(1000, 600, o);
    const seen = new Map(list.map((p) => [p.color, p.alpha]));
    expect([...seen.keys()].sort()).toEqual(["#111111", "#222222", "#333333"]);
    expect(seen.get("#111111")).toBe(0.72);
    expect(seen.get("#222222")).toBe(0.3);
    expect(seen.get("#333333")).toBe(1); // out-of-range opacity is clamped
  });

  it("is repeatable with a seed, and different for different seeds", () => {
    expect(make(800, 600, opts, 5)).toEqual(make(800, 600, opts, 5));
    expect(make(800, 600, opts, 5)).not.toEqual(make(800, 600, opts, 6));
  });

  it("never produces NaN, even on an empty canvas", () => {
    for (const p of make(0, 0)) {
      for (const v of [p.x, p.y, p.baseAngle, p.baseRadiusX, p.baseRadiusY, p.ambientX, p.ambientY, p.radius, p.alpha, p.phase, p.speed]) {
        expect(Number.isFinite(v)).toBe(true);
      }
    }
  });

  it("falls back to a colour if the palette has a hole", () => {
    const list = createParticles(500, 500, { density: opts.density, ringShare: 0.5, palette: [] }, createRng(1));
    expect(list[0]?.color).toBeTruthy();
  });
});
