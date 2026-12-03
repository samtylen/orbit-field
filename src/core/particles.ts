import type { Particle, PaletteEntry, ResolvedOptions } from "./types";

const DEFAULT_ALPHA = 0.72;
const MAX_RING_RADIUS_X = 590;
const MAX_RING_RADIUS_Y = 310;

function readPalette(entry: PaletteEntry | undefined, fallback: string): { color: string; alpha: number } {
  if (entry === undefined) return { color: fallback, alpha: DEFAULT_ALPHA };
  if (typeof entry === "string") return { color: entry, alpha: DEFAULT_ALPHA };
  const a = entry.alpha;
  return { color: entry.color, alpha: typeof a === "number" && Number.isFinite(a) ? Math.min(1, Math.max(0, a)) : DEFAULT_ALPHA };
}

/** Number of dots for a canvas of the given width. */
export function particleCount(width: number, options: Pick<ResolvedOptions, "density">): number {
  return width < options.density.breakpoint ? options.density.small : options.density.large;
}

/**
 * Lays out the dots: a share of them evenly spread around an elliptical ring (with some jitter),
 * the rest scattered across the canvas. Uses only the supplied random function, so a seeded one gives the same layout.
 */
export function createParticles(
  width: number,
  height: number,
  options: Pick<ResolvedOptions, "density" | "ringShare" | "palette">,
  rng: () => number,
): Particle[] {
  const count = particleCount(width, options);
  const ringCount = count * options.ringShare;
  const list: Particle[] = [];
  const fallbackColor = "#64748B";

  for (let i = 0; i < count; i++) {
    const isRing = i < ringCount;
    const angle = (ringCount > 0 ? i / ringCount : 0) * Math.PI * 2 + (rng() - 0.5) * 0.28;
    const spread = 0.5 + rng() * 0.5;
    const pick = options.palette[Math.floor(rng() * options.palette.length)];
    const { color, alpha } = readPalette(pick, fallbackColor);

    list.push({
      baseAngle: angle,
      baseRadiusX: Math.min(width * 0.47, MAX_RING_RADIUS_X) * spread,
      baseRadiusY: Math.min(height * 0.43, MAX_RING_RADIUS_Y) * spread,
      ambientX: rng() * width,
      ambientY: rng() * height,
      isRing,
      x: width / 2,
      y: height * 0.46,
      vx: 0,
      vy: 0,
      radius: 1.3 + rng() * 1.6,
      color,
      alpha,
      phase: rng() * Math.PI * 2,
      speed: 0.00016 + rng() * 0.0002,
      placed: false,
    });
  }
  return list;
}
