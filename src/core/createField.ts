import { resolveOptions } from "./options";
import { createParticles } from "./particles";
import { REFERENCE_FRAME_MS, addRipple, step } from "./physics";
import { createRng } from "./random";
import type { FieldOptions, FieldState, PointerState, ResolvedOptions } from "./types";

/** A running animation on one canvas. */
export interface Field {
  /** Stops the animation. Stays stopped, even when the canvas becomes visible, until `resume()`. */
  pause(): void;
  /** Starts again after `pause()` (does nothing while reduced motion keeps the animation still). */
  resume(): void;
  /** Changes options. Anything not passed keeps its current value. */
  update(options: FieldOptions): void;
  /** Stops everything and removes every listener and observer. Safe to call more than once. */
  destroy(): void;
  /** True while frames are being drawn. */
  readonly running: boolean;
}

const RESIZE_DEBOUNCE_MS = 120;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

const inertField: Field = {
  pause() {},
  resume() {},
  update() {},
  destroy() {},
  get running() {
    return false;
  },
};

type Cleanup = () => void;

/**
 * Draws the animation on `canvas`.
 *
 * The canvas should be sized by CSS (for example `position: absolute; inset: 0; width: 100%; height: 100%`);
 * its drawing size is set from its on-screen size and the device pixel ratio.
 */
export function createField(canvas: HTMLCanvasElement, options: FieldOptions = {}): Field {
  const ctx = canvas.getContext("2d");
  if (!ctx) return inertField;

  let raw: FieldOptions = { ...options };
  let opts: ResolvedOptions = resolveOptions(raw);
  const state: FieldState = { width: 0, height: 0, particles: [], ripples: [] };
  const pointer: PointerState = { x: -9999, y: -9999, active: false };

  let rafId: number | null = null;
  let lastTime: number | null = null;
  let userPaused = false;
  let tabHidden = false;
  let offscreen = false;
  let reduced = false;
  let destroyed = false;
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  let cleanups: Cleanup[] = [];

  // ---- size, layout, drawing -------------------------------------------------

  function measure(): void {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, opts.maxDpr);
    state.width = rect.width;
    state.height = rect.height;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function layout(): void {
    state.particles = createParticles(state.width, state.height, opts, createRng(opts.seed));
    state.ripples.length = 0;
  }

  function render(): void {
    const c = ctx!;
    c.clearRect(0, 0, state.width, state.height);
    const list = state.particles;
    for (let i = 0; i < list.length; i++) {
      const p = list[i] as (typeof list)[number];
      c.globalAlpha = p.alpha;
      c.fillStyle = p.color;
      c.beginPath();
      c.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  /** One still frame: every dot on its starting place. Used when reduced motion is on. */
  function drawStill(): void {
    step(state, REFERENCE_FRAME_MS, 0, opts, null);
    render();
  }

  // ---- the animation loop ----------------------------------------------------

  function shouldRun(): boolean {
    return !destroyed && !userPaused && !reduced && !(opts.pauseWhenHidden && (tabHidden || offscreen));
  }

  function frame(now: number): void {
    rafId = null;
    if (!shouldRun()) return;
    const dt = lastTime === null ? REFERENCE_FRAME_MS : now - lastTime;
    lastTime = now;
    step(state, dt, now, opts, pointer.active ? pointer : null);
    render();
    rafId = requestAnimationFrame(frame);
  }

  function sync(): void {
    if (shouldRun()) {
      if (rafId === null) {
        lastTime = null;
        rafId = requestAnimationFrame(frame);
      }
    } else if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // ---- listeners -------------------------------------------------------------

  function computeReduced(): boolean {
    if (opts.reducedMotion === "static") return true;
    if (opts.reducedMotion === "ignore") return false;
    return typeof window.matchMedia === "function" ? window.matchMedia(REDUCED_MOTION_QUERY).matches : false;
  }

  function listen(target: EventTarget, type: string, handler: (e: Event) => void, passive = false): void {
    target.addEventListener(type, handler, passive ? { passive: true } : undefined);
    cleanups.push(() => target.removeEventListener(type, handler));
  }

  function clearListeners(): void {
    for (const undo of cleanups) undo();
    cleanups = [];
  }

  function localPoint(e: Event): { x: number; y: number; inside: boolean } {
    const rect = canvas.getBoundingClientRect();
    const { clientX, clientY } = e as PointerEvent;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    return { x, y, inside: x >= 0 && x <= rect.width && y >= 0 && y <= rect.height };
  }

  function setupListeners(): void {
    clearListeners();

    // Reduced motion: follow the user's setting while the page is open.
    if (opts.reducedMotion === "auto" && typeof window.matchMedia === "function") {
      const mql = window.matchMedia(REDUCED_MOTION_QUERY);
      const onChange = (): void => {
        const next = computeReduced();
        if (next === reduced) return;
        reduced = next;
        setupListeners();
        if (reduced) {
          sync(); // stops the loop
          layout(); // back to the starting layout instead of freezing mid-motion
          drawStill();
        } else {
          sync();
        }
      };
      if (typeof mql.addEventListener === "function") {
        mql.addEventListener("change", onChange);
        cleanups.push(() => mql.removeEventListener("change", onChange));
      } else if (typeof mql.addListener === "function") {
        mql.addListener(onChange); // older Safari
        cleanups.push(() => mql.removeListener(onChange));
      }
    }

    // Pause when the tab is hidden or the canvas is scrolled out of view.
    if (opts.pauseWhenHidden) {
      tabHidden = document.hidden === true;
      listen(document, "visibilitychange", () => {
        tabHidden = document.hidden === true;
        sync();
      });
      if (typeof IntersectionObserver !== "undefined") {
        const io = new IntersectionObserver((entries) => {
          const last = entries[entries.length - 1];
          if (!last) return;
          offscreen = !last.isIntersecting;
          sync();
        });
        io.observe(canvas);
        cleanups.push(() => io.disconnect());
      }
    } else {
      tabHidden = false;
      offscreen = false;
    }

    // Cursor and clicks: not needed when the animation is still.
    if (!reduced) {
      const target: EventTarget =
        opts.pointerTarget === "window" ? window : opts.pointerTarget === "parent" ? (canvas.parentElement ?? window) : opts.pointerTarget;

      if (opts.pointer !== false) {
        listen(
          target,
          "pointermove",
          (e) => {
            const p = localPoint(e);
            pointer.x = p.x;
            pointer.y = p.y;
            pointer.active = p.inside;
          },
          true,
        );
        listen(target, "pointerleave", () => {
          pointer.active = false;
        });
        if (target === window) listen(document, "mouseleave", () => (pointer.active = false));
        const releaseTouch = (e: Event): void => {
          if ((e as PointerEvent).pointerType === "touch") pointer.active = false;
        };
        listen(target, "pointerup", releaseTouch, true);
        listen(target, "pointercancel", releaseTouch, true);
      }

      if (opts.ripples !== false) {
        const max = opts.ripples.max;
        listen(
          target,
          "pointerdown",
          (e) => {
            const p = localPoint(e);
            if (p.inside) addRipple(state, p.x, p.y, max);
          },
          true,
        );
      }
    }

    // Resize: keep the drawing size right straight away, rebuild the dots only once resizing settles.
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width === state.width && rect.height === state.height) return;
        measure();
        if (rafId === null) render(); // setting the canvas size clears it
        if (resizeTimer !== null) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          resizeTimer = null;
          layout();
          if (reduced) drawStill();
        }, RESIZE_DEBOUNCE_MS);
      });
      ro.observe(canvas);
      cleanups.push(() => {
        ro.disconnect();
        if (resizeTimer !== null) clearTimeout(resizeTimer);
        resizeTimer = null;
      });
    }
  }

  // ---- start -----------------------------------------------------------------

  function start(): void {
    reduced = computeReduced();
    measure();
    layout();
    setupListeners();
    if (reduced) drawStill();
    sync();
  }

  start();

  return {
    pause() {
      if (destroyed) return;
      userPaused = true;
      sync();
    },
    resume() {
      if (destroyed) return;
      userPaused = false;
      sync();
    },
    update(next: FieldOptions) {
      if (destroyed) return;
      raw = { ...raw, ...next };
      opts = resolveOptions(raw);
      pointer.active = false;
      start();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      sync();
      clearListeners();
    },
    get running() {
      return rafId !== null;
    },
  };
}
