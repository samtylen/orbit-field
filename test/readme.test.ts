import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveOptions } from "orbit-field";

const readme = readFileSync(resolve(process.cwd(), "README.md"), "utf8");

/** Reads the default shown in the README options table for one option name. */
function documented(name: string): string {
  const row = readme.split("\n").find((l) => l.startsWith(`| \`${name}\` |`));
  if (!row) throw new Error(`README has no row for ${name}`);
  const cell = row.split("|")[2]!.trim();
  return cell.replace(/`/g, "");
}

describe("README options table", () => {
  const o = resolveOptions({});
  const p = o.pointer as Exclude<typeof o.pointer, false>;
  const r = o.ripples as Exclude<typeof o.ripples, false>;

  const expected: Record<string, unknown> = {
    "density.small": o.density.small,
    "density.large": o.density.large,
    "density.breakpoint": o.density.breakpoint,
    ringShare: o.ringShare,
    spring: o.spring,
    damping: o.damping,
    "pointer.radius": p.radius,
    "pointer.strength": p.strength,
    "pointer.swirl": p.swirl,
    "ripples.speed": r.speed,
    "ripples.band": r.band,
    "ripples.strength": r.strength,
    "ripples.decay": r.decay,
    "ripples.max": r.max,
    maxDpr: o.maxDpr,
    pointerTarget: `"${o.pointerTarget as string}"`,
    reducedMotion: `"${o.reducedMotion}"`,
    pauseWhenHidden: o.pauseWhenHidden,
  };

  for (const [name, value] of Object.entries(expected)) {
    it(`documents the real default for ${name}`, () => {
      expect(documented(name)).toBe(String(value));
    });
  }
});
