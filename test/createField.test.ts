import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createField } from "../src/core/createField";
import { installDom, type Dot } from "./dom";

let dom: ReturnType<typeof installDom>;
const opts = { seed: 1, density: { small: 20, large: 20 } };
const dist = (a: Dot, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

beforeEach(() => {
  dom = installDom();
});
afterEach(() => {
  dom.restore();
  document.body.innerHTML = "";
});

/** Runs a field for `frames` frames, optionally poking it first, and returns the last frame it drew. */
function runScenario(poke?: (c: ReturnType<typeof dom.makeCanvas>) => void, frames = 12, extra: Record<string, unknown> = {}): Dot[] {
  const c = dom.makeCanvas();
  const f = createField(c.canvas, { ...opts, ...extra });
  dom.run(20);
  poke?.(c);
  dom.run(frames, 20 * (1000 / 60));
  const out = c.lastFrame();
  f.destroy();
  c.remove();
  return out;
}

describe("drawing", () => {
  it("sizes the canvas from its on-screen size and the pixel ratio, capped by maxDpr", () => {
    dom.setDpr(3);
    const c = dom.makeCanvas(400, 300);
    createField(c.canvas, opts);
    expect(c.canvas.width).toBe(800);
    expect(c.canvas.height).toBe(600);
    expect(c.calls.setTransform[c.calls.setTransform.length - 1]).toEqual([2, 0, 0, 2, 0, 0]);
  });

  it("draws every dot each frame, clearing first, and leaves the opacity at 1", () => {
    const c = dom.makeCanvas();
    createField(c.canvas, opts);
    dom.run(3);
    expect(c.frameCount()).toBe(3);
    expect(c.calls.clearRect).toBe(3);
    expect(c.lastFrame()).toHaveLength(20);
    expect(c.ctx.globalAlpha).toBe(1);
  });

  it("puts the dots on their places from the first frame, not bunched in the centre", () => {
    const c = dom.makeCanvas(800, 600);
    createField(c.canvas, { ...opts, density: { small: 50, large: 50 } });
    dom.run(1);
    const spread = c.lastFrame().filter((d) => Math.abs(d.x - 400) > 40).length;
    expect(spread).toBeGreaterThan(25);
  });

  it("copes with a canvas that has no size", () => {
    const c = dom.makeCanvas(0, 0);
    expect(() => {
      createField(c.canvas, opts);
      dom.run(3);
    }).not.toThrow();
    expect(c.canvas.width).toBe(1);
    expect(c.canvas.height).toBe(1);
  });

  it("does nothing, without throwing, when the canvas cannot draw", () => {
    const c = dom.makeCanvas();
    (c.canvas as unknown as { getContext: () => null }).getContext = () => null;
    const f = createField(c.canvas, opts);
    expect(f.running).toBe(false);
    expect(() => {
      f.pause();
      f.resume();
      f.update({ seed: 2 });
      f.destroy();
    }).not.toThrow();
  });
});

describe("loop", () => {
  it("keeps asking for frames, and pause and resume stop and start it", () => {
    const c = dom.makeCanvas();
    const f = createField(c.canvas, opts);
    expect(f.running).toBe(true);
    dom.run(2);
    expect(dom.pendingFrames()).toBe(1);
    f.pause();
    expect(f.running).toBe(false);
    expect(dom.pendingFrames()).toBe(0);
    f.resume();
    expect(f.running).toBe(true);
    expect(dom.pendingFrames()).toBe(1);
    f.resume(); // resuming twice must not queue twice
    expect(dom.pendingFrames()).toBe(1);
  });

  it("a pause by the user survives the canvas becoming visible again", () => {
    const c = dom.makeCanvas();
    const f = createField(c.canvas, opts);
    f.pause();
    dom.setHidden(true);
    dom.setHidden(false);
    dom.io()[0]?.emit(true);
    expect(f.running).toBe(false);
    f.resume();
    expect(f.running).toBe(true);
  });
});

describe("destroy", () => {
  it("cancels the frame, removes every listener and observer, and is safe to repeat", () => {
    const c = dom.makeCanvas();
    dom.resetListeners();
    const f = createField(c.canvas, opts);
    expect(dom.liveCount()).toBeGreaterThan(0);
    f.destroy();
    expect(f.running).toBe(false);
    expect(dom.pendingFrames()).toBe(0);
    expect(dom.liveTypes()).toEqual([]);
    expect(dom.io()).toHaveLength(0);
    expect(dom.ro()).toHaveLength(0);
    expect(() => f.destroy()).not.toThrow();
  });

  it("ignores everything afterwards", () => {
    const c = dom.makeCanvas();
    const f = createField(c.canvas, opts);
    f.destroy();
    f.resume();
    f.update({ seed: 5 });
    expect(dom.pendingFrames()).toBe(0);
    expect(f.running).toBe(false);
    expect(dom.liveTypes()).toEqual([]);
  });

  it("removes its media-query listener too", () => {
    const c = dom.makeCanvas();
    const f = createField(c.canvas, opts);
    expect(dom.mediaListeners()).toBe(1);
    f.destroy();
    expect(dom.mediaListeners()).toBe(0);
  });
});

describe("cursor", () => {
  it("pushes dots away from the cursor", () => {
    const control = runScenario();
    const first = control[0] as Dot;
    const pushed = runScenario((c) => dom.fire(c.parent, "pointermove", { clientX: first.x + 10, clientY: first.y }));
    expect(dist(pushed[0] as Dot, { x: first.x + 10, y: first.y })).toBeGreaterThan(dist(control[0] as Dot, { x: first.x + 10, y: first.y }) + 5);
  });

  it("ignores the cursor when it is outside the canvas", () => {
    const control = runScenario();
    const out = runScenario((c) => dom.fire(c.parent, "pointermove", { clientX: -80, clientY: 300 }));
    expect(out).toEqual(control);
  });

  it("stops pushing when the pointer leaves", () => {
    const control = runScenario();
    const first = control[0] as Dot;
    const left = runScenario((c) => {
      dom.fire(c.parent, "pointermove", { clientX: first.x + 10, clientY: first.y });
      dom.fire(c.parent, "pointerleave");
    });
    expect(left).toEqual(control);
  });

  it("lets go when a finger is lifted (touch), unlike a mouse button", () => {
    const control = runScenario();
    const first = control[0] as Dot;
    const lifted = runScenario((c) => {
      dom.fire(c.parent, "pointermove", { clientX: first.x + 10, clientY: first.y, pointerType: "touch" });
      dom.fire(c.parent, "pointerup", { pointerType: "touch" });
    });
    expect(lifted).toEqual(control);
  });

  it("listens on the parent by default, so the window alone does nothing", () => {
    const control = runScenario();
    const first = control[0] as Dot;
    const viaWindow = runScenario(() => dom.fire(window, "pointermove", { clientX: first.x + 10, clientY: first.y }));
    expect(viaWindow).toEqual(control);
  });

  it("listens on the window when asked", () => {
    const control = runScenario(undefined, 12, { pointerTarget: "window" });
    const first = control[0] as Dot;
    const pushed = runScenario(() => dom.fire(window, "pointermove", { clientX: first.x + 10, clientY: first.y }), 12, { pointerTarget: "window" });
    expect(pushed).not.toEqual(control);
  });

  it("registers no cursor listeners when the cursor is turned off", () => {
    const c = dom.makeCanvas();
    dom.resetListeners();
    createField(c.canvas, { ...opts, pointer: false });
    expect(dom.liveTypes()).not.toContain("pointermove");
    expect(dom.liveTypes()).toContain("pointerdown"); // ripples still on
  });
});

describe("ripples", () => {
  it("a click inside the canvas sends a ripple through the dots", () => {
    const atClick = runScenario(undefined, 0)[0] as Dot; // where the first dot is at the moment of the click
    const control = runScenario(undefined, 6);
    const rippled = runScenario((c) => dom.fire(c.parent, "pointerdown", { clientX: atClick.x - 12, clientY: atClick.y }), 6);
    expect(rippled).not.toEqual(control);
    // the first dot is pushed away from the click (to the right of it)
    expect((rippled[0] as Dot).x - (control[0] as Dot).x).toBeGreaterThan(1);
  });

  it("a click outside the canvas does nothing", () => {
    const control = runScenario(undefined, 6);
    const out = runScenario((c) => dom.fire(c.parent, "pointerdown", { clientX: -50, clientY: 264 }), 6);
    expect(out).toEqual(control);
  });

  it("registers no click listener when ripples are turned off", () => {
    const c = dom.makeCanvas();
    dom.resetListeners();
    createField(c.canvas, { ...opts, ripples: false });
    expect(dom.liveTypes()).not.toContain("pointerdown");
  });
});

describe("reduced motion", () => {
  it("draws one still frame, never loops and listens to no cursor", () => {
    dom.setReducedQuietly(true);
    const c = dom.makeCanvas();
    dom.resetListeners();
    const f = createField(c.canvas, opts);
    expect(c.frameCount()).toBe(1);
    expect(c.lastFrame()).toHaveLength(20);
    expect(f.running).toBe(false);
    expect(dom.pendingFrames()).toBe(0);
    expect(dom.liveTypes()).not.toContain("pointermove");
    expect(dom.liveTypes()).not.toContain("pointerdown");
  });

  it("'static' is still even when the system allows motion, and 'ignore' moves even when it does not", () => {
    const a = dom.makeCanvas();
    const fa = createField(a.canvas, { ...opts, reducedMotion: "static" });
    expect(fa.running).toBe(false);
    expect(a.frameCount()).toBe(1);

    dom.setReducedQuietly(true);
    const b = dom.makeCanvas();
    const fb = createField(b.canvas, { ...opts, reducedMotion: "ignore" });
    expect(fb.running).toBe(true);
  });

  it("follows the system setting while the page is open", () => {
    const c = dom.makeCanvas();
    const f = createField(c.canvas, opts);
    dom.run(5);
    expect(f.running).toBe(true);

    dom.setReduced(true);
    expect(f.running).toBe(false);
    expect(dom.pendingFrames()).toBe(0);
    const stillFrames = c.frameCount();
    dom.run(5);
    expect(c.frameCount()).toBe(stillFrames); // nothing more is drawn

    dom.setReduced(false);
    expect(f.running).toBe(true);
    expect(dom.pendingFrames()).toBe(1);
  });

  it("the still frame is the same one every time (back to the starting layout)", () => {
    dom.setReducedQuietly(true);
    const a = dom.makeCanvas();
    createField(a.canvas, opts);
    const first = a.lastFrame();

    dom.setReducedQuietly(false);
    const b = dom.makeCanvas();
    createField(b.canvas, opts);
    dom.run(40); // animate for a while
    dom.setReduced(true); // then reduced motion switches on
    expect(b.lastFrame()).toEqual(first);
  });
});

describe("hidden tab and scrolled away", () => {
  it("stops when scrolled out of view and starts again when back, without queuing twice", () => {
    const c = dom.makeCanvas();
    const f = createField(c.canvas, opts);
    const io = dom.io()[0];
    io?.emit(false);
    expect(f.running).toBe(false);
    expect(dom.pendingFrames()).toBe(0);
    io?.emit(true);
    io?.emit(true);
    expect(f.running).toBe(true);
    expect(dom.pendingFrames()).toBe(1);
  });

  it("stops when the tab is hidden and starts again when shown", () => {
    const c = dom.makeCanvas();
    const f = createField(c.canvas, opts);
    dom.setHidden(true);
    expect(f.running).toBe(false);
    dom.setHidden(false);
    expect(f.running).toBe(true);
  });

  it("ignores both when pauseWhenHidden is off", () => {
    const c = dom.makeCanvas();
    dom.resetListeners();
    const f = createField(c.canvas, { ...opts, pauseWhenHidden: false });
    expect(dom.allIo()).toHaveLength(0);
    expect(dom.liveTypes()).not.toContain("visibilitychange");
    dom.setHidden(true);
    expect(f.running).toBe(true);
  });
});

describe("resize", () => {
  it("resizes the drawing at once but rebuilds the dots only after resizing settles", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const c = dom.makeCanvas(500, 400);
    const f = createField(c.canvas, { seed: 1, density: { small: 5, large: 9, breakpoint: 640 } });
    dom.run(2);
    expect(c.lastFrame()).toHaveLength(5);

    c.setSize(700, 400);
    dom.ro()[0]?.emit();
    expect(c.canvas.width).toBe(700); // right away
    c.setSize(900, 400);
    dom.ro()[0]?.emit();
    expect(c.canvas.width).toBe(900);
    dom.run(1);
    expect(c.lastFrame()).toHaveLength(5); // still the old dots

    vi.advanceTimersByTime(130);
    dom.run(1);
    expect(c.lastFrame()).toHaveLength(9); // rebuilt once, now the large count
    f.destroy();
  });

  it("ignores a size report that changes nothing", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const c = dom.makeCanvas(500, 400);
    createField(c.canvas, opts);
    dom.run(1);
    const before = c.calls.setTransform.length;
    dom.ro()[0]?.emit();
    expect(c.calls.setTransform.length).toBe(before);
  });

  it("redraws at once after a resize while still (a resized canvas is cleared)", () => {
    dom.setReducedQuietly(true);
    const c = dom.makeCanvas(500, 400);
    createField(c.canvas, opts);
    const frames = c.frameCount();
    c.setSize(520, 400);
    dom.ro()[0]?.emit();
    expect(c.frameCount()).toBeGreaterThan(frames);
  });
});

describe("update", () => {
  it("changes the dot count at once", () => {
    const c = dom.makeCanvas();
    const f = createField(c.canvas, opts);
    dom.run(1);
    expect(c.lastFrame()).toHaveLength(20);
    f.update({ density: { small: 7, large: 7 } });
    dom.run(1);
    expect(c.lastFrame()).toHaveLength(7);
  });

  it("keeps earlier options: updating one thing equals creating with both", () => {
    // Field A: created with ringShare, then spring is changed with update().
    const a = dom.makeCanvas();
    const fa = createField(a.canvas, { ...opts, ringShare: 0.3 });
    fa.update({ spring: 0.08 });
    dom.run(10);
    const updated = a.lastFrame();
    fa.destroy();

    // Field B: created with both from the start, run the same way.
    const b = dom.makeCanvas();
    createField(b.canvas, { ...opts, ringShare: 0.3, spring: 0.08 });
    dom.run(10);
    expect(b.lastFrame()).toEqual(updated);
  });

  it("removes listeners that are no longer needed", () => {
    const c = dom.makeCanvas();
    const f = createField(c.canvas, opts);
    expect(dom.liveTypes()).toContain("pointermove");
    f.update({ pointer: false });
    expect(dom.liveTypes()).not.toContain("pointermove");
    f.destroy();
    expect(dom.liveTypes()).toEqual([]);
  });
});
