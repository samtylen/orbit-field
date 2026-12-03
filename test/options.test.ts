import { describe, expect, it } from "vitest";
import { resolveOptions } from "../src/core/options";
import { palettes } from "../src/core/palettes";

describe("resolveOptions: defaults", () => {
  it("fills in every value", () => {
    const o = resolveOptions();
    expect(o.density).toEqual({ small: 180, large: 340, breakpoint: 640 });
    expect(o.ringShare).toBe(0.72);
    expect(o.spring).toBe(0.045);
    expect(o.damping).toBe(0.86);
    expect(o.pointer).toEqual({ radius: 155, strength: 3.5, swirl: 0.22 });
    expect(o.ripples).toEqual({ speed: 0.42, band: 48, strength: 4.8, decay: 0.96, max: 12 });
    expect(o.maxDpr).toBe(2);
    expect(o.pointerTarget).toBe("parent");
    expect(o.reducedMotion).toBe("auto");
    expect(o.pauseWhenHidden).toBe(true);
    expect(o.seed).toBeUndefined();
    expect(o.palette).toEqual(palettes.neutral);
  });

  it("returns the same result for undefined and for an empty object", () => {
    expect(resolveOptions(undefined)).toEqual(resolveOptions({}));
  });
});

describe("resolveOptions: overrides", () => {
  it("merges partial sections with the defaults", () => {
    const o = resolveOptions({ pointer: { radius: 100 }, density: { large: 50 }, ripples: { max: 3 } });
    expect(o.pointer).toEqual({ radius: 100, strength: 3.5, swirl: 0.22 });
    expect(o.density).toEqual({ small: 180, large: 50, breakpoint: 640 });
    expect(o.ripples).toMatchObject({ max: 3, band: 48 });
  });

  it("turns pointer and ripples off with false", () => {
    const o = resolveOptions({ pointer: false, ripples: false });
    expect(o.pointer).toBe(false);
    expect(o.ripples).toBe(false);
  });

  it("keeps valid simple values and a seed", () => {
    const o = resolveOptions({ spring: 0.1, damping: 0.9, ringShare: 0.5, maxDpr: 3, reducedMotion: "static", pauseWhenHidden: false, seed: 123 });
    expect(o).toMatchObject({ spring: 0.1, damping: 0.9, ringShare: 0.5, maxDpr: 3, reducedMotion: "static", pauseWhenHidden: false, seed: 123 });
  });

  it("accepts an element or 'window' as the pointer target", () => {
    const el = document.createElement("div");
    expect(resolveOptions({ pointerTarget: el }).pointerTarget).toBe(el);
    expect(resolveOptions({ pointerTarget: "window" }).pointerTarget).toBe("window");
  });

  it("does not change what it was given, and does not share the palette array with the presets", () => {
    const input = { palette: ["#fff"], density: { small: 10 } };
    const copy = JSON.parse(JSON.stringify(input));
    resolveOptions(input);
    expect(input).toEqual(copy);
    resolveOptions().palette.push("#000");
    expect(resolveOptions().palette).toEqual(palettes.neutral);
  });
});

describe("resolveOptions: invalid values fall back safely", () => {
  it("replaces bad numbers with the defaults", () => {
    const o = resolveOptions({
      spring: Number.NaN,
      damping: 5,
      ringShare: 2,
      maxDpr: 100,
      density: { small: -5, large: Number.POSITIVE_INFINITY, breakpoint: "wide" as unknown as number },
      pointer: { radius: -1, strength: "x" as unknown as number },
      ripples: { decay: 1, max: 0 },
    });
    expect(o.spring).toBe(0.045);
    expect(o.damping).toBe(0.86);
    expect(o.ringShare).toBe(0.72);
    expect(o.maxDpr).toBe(2);
    expect(o.density).toEqual({ small: 180, large: 340, breakpoint: 640 });
    expect(o.pointer).toMatchObject({ radius: 155, strength: 3.5 });
    expect(o.ripples).toMatchObject({ decay: 0.96, max: 12 });
  });

  it("replaces unknown choices and an empty palette", () => {
    const o = resolveOptions({ reducedMotion: "nope" as never, pointerTarget: "somewhere" as never, palette: [], seed: Number.NaN });
    expect(o.reducedMotion).toBe("auto");
    expect(o.pointerTarget).toBe("parent");
    expect(o.palette).toEqual(palettes.neutral);
    expect(o.seed).toBeUndefined();
  });

  it("copes with null and non-object sections", () => {
    const o = resolveOptions({ density: null as never, pointer: null as never, ripples: 7 as never });
    expect(o.density).toEqual({ small: 180, large: 340, breakpoint: 640 });
    expect(o.pointer).toMatchObject({ radius: 155 });
    expect(o.ripples).toMatchObject({ band: 48 });
    expect(() => resolveOptions(null as never)).not.toThrow();
  });
});
