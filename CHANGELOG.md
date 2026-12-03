# Changelog

## 0.1.0 (2026-12-03)

- Repository created, build, test and CI scaffolding. Nothing published yet.
- Core, no canvas yet: pure `step()` physics, particle layout, seeded random generator, validated options with safe fallbacks, colour presets (`neutral`, `multicolor`).
- Motion no longer depends on the screen's refresh rate: spring, damping and ripple fade are scaled by the real time step (60 Hz and 120 Hz paths agree within about 1.5%; the old per-frame code differed by about 20 px of 300 after half a second).
- A ripple limit (default 12) so rapid clicks cannot pile up forever.
- 47 tests; deliberate breakage of the time step, cursor direction, ripple fade and pause clamp is caught.
- `createField(canvas, options)`: draws and animates on a canvas. Returns `{ pause, resume, update, destroy, running }`.
  - Cursor pushes dots away; clicks send ripples. Listens on the canvas's parent by default (`pointerTarget`), not the whole page.
  - A lifted finger lets go (touch), so dots no longer stay pushed away on phones.
  - Pauses when the tab is hidden or the canvas is scrolled out of view (`pauseWhenHidden`). A pause by the user is never overridden.
  - Reduced motion: follows the system setting live (`reducedMotion: "auto"`), or `"static"` / `"ignore"`. When still, it draws one frame and attaches no cursor listeners.
  - Resizing updates the drawing size at once and rebuilds the dots only after resizing settles (120 ms).
  - `destroy()` removes every listener, observer, timer and pending frame; safe to call twice.
  - Physics no longer creates an object per dot per frame.
- 80 tests, plus a check that nine deliberate breakages of the wrapper are all caught; verified on a real canvas in headless Chrome.
- React wrapper (`orbit-field/react`): `<OrbitField />` and `useOrbitField(ref, options)`.
  - Options are props. A new object with the same contents every render does nothing; a real change updates the running animation; removing a prop returns that option to its default.
  - Works in React Strict Mode, and renders on the server without touching `window`. The canvas is decorative (`aria-hidden`) and ignores mouse input.
  - `fieldRef` gives a stable handle (`pause`, `resume`, `update`, `destroy`, `running`) that is safe to use before mount and after unmount.
  - The React entry imports the core from the package instead of bundling a copy, and is marked `"use client"` for Next.js.
  - Tested on React 18.3 and 19.3. 94 tests; nine deliberate breakages of the wrapper are all caught; checked in a real browser in Strict Mode.
- Demo page (`demo/`), published with GitHub Pages: live controls for every main option, a snippet for the current settings, pause, destroy and recreate.
- Measured speed and size (`npm run bench`, `npm run size`); numbers and the machine they came from are in the README.
- Cut memory churn from about 25 KB to about 4.8 KB per frame at 340 dots (indexed loops, values kept in locals in `step` and `render`). Earlier note about "no object per dot" was incomplete: the measurement showed the old loops still allocated.
- README rewritten with real defaults; a test fails if the options table drifts from the code (112 tests).
- Packaging checked with publint and arethetypeswrong; added `typesVersions` so `orbit-field/react` resolves under old `node10` module resolution.
