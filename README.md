# orbit-field

A small animated background for web pages. A ring of dots drifts and orbits, springs back when the cursor pushes it, and ripples outward on click. It draws on a single `<canvas>`.

**Live demo:** https://samtylen.github.io/orbit-field/

**Status: not published to npm yet (version 0.0.0).**

- Plain TypeScript core, plus a small React component
- No runtime dependencies
- Follows `prefers-reduced-motion` (shows one still picture)
- Pauses when the tab is hidden or the canvas is scrolled out of view
- Motion is scaled by real elapsed time, so it looks the same on 60 Hz and 120 Hz screens

Many particle-background packages already exist. This one aims to be small, accessible and well tested, nothing more.

## Install

Not on npm yet. Once published:

```bash
npm install orbit-field
```

## Use

### Plain JavaScript or TypeScript

```ts
import { createField } from "orbit-field";

const canvas = document.querySelector("canvas")!;
const field = createField(canvas, { density: { large: 240 } });

field.pause();   // stays paused until resume()
field.resume();
field.update({ ringShare: 0.5 }); // only the options you pass change
field.destroy(); // removes every listener and observer
```

Size the canvas with CSS, for example `position: absolute; inset: 0; width: 100%; height: 100%`. Its drawing size is set from its on-screen size and the device pixel ratio. The cursor effect listens on the canvas's parent element by default.

### React (18 or 19)

```tsx
import { OrbitField } from "orbit-field/react";

export function Hero() {
  return (
    <section style={{ position: "relative" }}>
      <OrbitField density={{ large: 240 }} />
      <h1>Hello</h1>
    </section>
  );
}
```

The component is hidden from screen readers (`aria-hidden`) and never takes mouse input. It fills its container unless you pass `unstyled`. Pass `fieldRef` to get the `pause`, `resume`, `update` and `destroy` handle. Options are only re-applied when their values really change, so inline objects like `density={{ large: 240 }}` do not restart the animation on every render.

### Next.js and server rendering

The React entry is marked `"use client"`. The core touches the page only when `createField` is called, so importing it on the server is safe. Call `createField` in an effect, not during render.

## Options

Everything is optional. These are the defaults.

| Option | Default | What it does |
| --- | --- | --- |
| `palette` | `palettes.neutral` | Colours. Each entry is a CSS colour or `{ color, alpha }`. `palettes.multicolor` is also included. |
| `density.small` | `180` | Dot count when the canvas is narrower than `density.breakpoint`. |
| `density.large` | `340` | Dot count otherwise. |
| `density.breakpoint` | `640` | Width in pixels that separates small from large. |
| `ringShare` | `0.72` | Share of dots (0 to 1) that orbit in the ring. The rest drift around the canvas. |
| `spring` | `0.045` | How strongly dots are pulled back to their place, per 60 Hz frame. |
| `damping` | `0.86` | Share of speed kept each 60 Hz frame. Lower settles faster. |
| `pointer` | see below | Cursor push. `false` turns it off. |
| `pointer.radius` | `155` | Distance in pixels within which the cursor pushes dots. |
| `pointer.strength` | `3.5` | Push strength at the cursor. |
| `pointer.swirl` | `0.22` | Sideways swirl added to the push. |
| `ripples` | see below | Click ripples. `false` turns them off. |
| `ripples.speed` | `0.42` | Ring growth in pixels per millisecond. |
| `ripples.band` | `48` | Half-width in pixels of the ring that pushes dots. |
| `ripples.strength` | `4.8` | Push strength at the ring's start. |
| `ripples.decay` | `0.96` | Fraction of strength kept each 60 Hz frame. |
| `ripples.max` | `12` | Most ripples alive at once. The oldest is dropped. |
| `maxDpr` | `2` | Highest device pixel ratio used for drawing. |
| `pointerTarget` | `"parent"` | Where cursor and clicks are heard: `"parent"`, `"window"` or an element. |
| `reducedMotion` | `"auto"` | `"auto"` follows the user's setting, `"static"` always draws one still frame, `"ignore"` always animates. |
| `pauseWhenHidden` | `true` | Pause while the tab is hidden or the canvas is off screen. |
| `seed` | random | A fixed number gives the same layout every time. |

Invalid values (wrong type, out of range) fall back to the default instead of breaking the animation. A test checks that this table matches the defaults in the code.

## Accessibility

- With `prefers-reduced-motion: reduce`, nothing moves: one still frame is drawn. The setting is followed live while the page is open.
- The canvas is decorative. The React component sets `aria-hidden` and `pointer-events: none`.
- Animation stops when it cannot be seen, which saves battery.

## Size

Measured with esbuild (minified), then compressed. React is not counted.

| Piece | Minified | gzip | brotli |
| --- | --- | --- | --- |
| Core, everything exported | 7,707 B | 3,442 B | 3,161 B |
| Core, `createField` only | 7,437 B | 3,304 B | 3,036 B |
| React wrapper alone | 1,962 B | 887 B | 792 B |
| React wrapper plus core | 9,366 B | 4,015 B | 3,661 B |

Reproduce with `npm run build && npm run size`. Bundlers can drop unused exports because the package declares `sideEffects: false`.

## Speed

Measured on 2026-12-03 with `npm run bench` (`bench/frames.mjs`): Apple M4, 24 GB, Chrome 158 in headless mode with software rendering, 600 frames per scenario after 60 warm-up frames, 3 repeats, median shown. "Work per frame" is the time spent inside orbit-field's frame callback (its JavaScript and canvas commands). It leaves out the browser's own painting.

| Scenario | Mean | p95 | Worst frame | Frame rate |
| --- | --- | --- | --- | --- |
| 340 dots (default) | 0.14 ms | 0.2 ms | 0.4 ms | 60 fps, 0% late frames |
| 340 dots, cursor moving and clicking | 0.18 ms | 0.3 ms | 0.5 ms | 60 fps, 0% late frames |
| 1,000 dots | 0.40 ms | 0.6 ms | 1.2 ms | 60 fps, 0% late frames |

Under Chrome's 4x and 6x CPU slowdown (2x display), the frame rate stayed at 60 fps with 0% late frames. Chrome's slowdown does not stretch very short tasks, so work per frame is not reported for those runs.

Memory: about 4.8 KB of new objects per frame at 340 dots, measured as heap growth. Most of that is probably inside the browser's canvas calls.

**Limits of these numbers:** one laptop, one browser, headless, no GPU. A phone is slower. Open the live demo on your own device to see how it behaves there.

## Tested on

- Chrome 158 (headless) for the speed numbers above
- Node 22 and 24 with jsdom for the 94 unit tests, run with React 19 and React 18
- Package loading (ESM and CommonJS) on Node 18, 20, 22 and 24

Not tested: Safari, Firefox, real phones, screen readers. Reports are welcome.

## Known limitations

- Dots are drawn with one canvas path each. Thousands of dots will be slower than a WebGL approach.
- The spring overshoots by design (about 29%), which gives the bouncy feel.
- No built-in resize animation. When the canvas size settles, the dots are laid out again.

## Development

```bash
npm install
npm test        # unit tests
npm run build   # ESM, CommonJS and type declarations
npm run smoke   # loads the built package
npm run size    # size report
npm run bench   # speed report (needs Chrome)
```

## License

MIT, Copyright (c) 2026 Kweku Sam
