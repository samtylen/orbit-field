# Changelog

## Unreleased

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
