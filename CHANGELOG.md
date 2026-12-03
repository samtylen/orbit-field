# Changelog

## Unreleased

- Repository created, build, test and CI scaffolding. Nothing published yet.
- Core, no canvas yet: pure `step()` physics, particle layout, seeded random generator, validated options with safe fallbacks, colour presets (`neutral`, `multicolor`).
- Motion no longer depends on the screen's refresh rate: spring, damping and ripple fade are scaled by the real time step (60 Hz and 120 Hz paths agree within about 1.5%; the old per-frame code differed by about 20 px of 300 after half a second).
- A ripple limit (default 12) so rapid clicks cannot pile up forever.
- 47 tests; deliberate breakage of the time step, cursor direction, ripple fade and pause clamp is caught.
