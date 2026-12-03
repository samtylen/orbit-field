import { vi } from "vitest";

export interface Dot {
  x: number;
  y: number;
  r: number;
  alpha: number;
  color: string;
}

/** Controllable stand-ins for the browser features createField uses (jsdom has none of them). */
export function installDom() {
  const g = globalThis as unknown as Record<string, unknown>;
  const saved: Array<() => void> = [];
  const override = (obj: object, key: string, value: unknown) => {
    const had = Object.prototype.hasOwnProperty.call(obj, key);
    const prev = (obj as Record<string, unknown>)[key];
    Object.defineProperty(obj, key, { configurable: true, writable: true, value });
    saved.push(() => {
      if (had) Object.defineProperty(obj, key, { configurable: true, writable: true, value: prev });
      else delete (obj as Record<string, unknown>)[key];
    });
  };

  // --- animation frames, advanced by hand
  let rafNext = 1;
  const rafQueue = new Map<number, FrameRequestCallback>();
  override(g, "requestAnimationFrame", (cb: FrameRequestCallback) => {
    const id = rafNext++;
    rafQueue.set(id, cb);
    return id;
  });
  override(g, "cancelAnimationFrame", (id: number) => rafQueue.delete(id));
  override(window, "requestAnimationFrame", g.requestAnimationFrame);
  override(window, "cancelAnimationFrame", g.cancelAnimationFrame);

  // --- reduced motion
  const mqListeners = new Set<() => void>();
  const mql = {
    matches: false,
    addEventListener: (_t: string, fn: () => void) => mqListeners.add(fn),
    removeEventListener: (_t: string, fn: () => void) => mqListeners.delete(fn),
  };
  override(window, "matchMedia", () => mql);

  // --- observers
  class FakeIO {
    static all: FakeIO[] = [];
    disconnected = false;
    constructor(public cb: IntersectionObserverCallback) {
      FakeIO.all.push(this);
    }
    observe() {}
    disconnect() {
      this.disconnected = true;
    }
    emit(isIntersecting: boolean) {
      this.cb([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
    }
  }
  class FakeRO {
    static all: FakeRO[] = [];
    disconnected = false;
    constructor(public cb: ResizeObserverCallback) {
      FakeRO.all.push(this);
    }
    observe() {}
    disconnect() {
      this.disconnected = true;
    }
    emit() {
      this.cb([], this as unknown as ResizeObserver);
    }
  }
  override(g, "IntersectionObserver", FakeIO);
  override(g, "ResizeObserver", FakeRO);

  // --- page visibility and pixel ratio
  let hidden = false;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  saved.push(() => delete (document as unknown as Record<string, unknown>).hidden);
  override(window, "devicePixelRatio", 1);

  // --- listener bookkeeping (to prove everything added is removed)
  const live = new Map<string, number>();
  const ids = new WeakMap<object, number>();
  let idSeq = 0;
  const idOf = (o: object) => {
    if (!ids.has(o)) ids.set(o, ++idSeq);
    return ids.get(o) as number;
  };
  const key = (t: object, type: string, fn: unknown) => `${idOf(t)}|${type}|${idOf(fn as object)}`;
  const proto = EventTarget.prototype;
  const origAdd = proto.addEventListener;
  const origRemove = proto.removeEventListener;
  proto.addEventListener = function (this: EventTarget, type: string, fn: EventListenerOrEventListenerObject | null, opts?: unknown) {
    if (fn) live.set(key(this, type, fn), (live.get(key(this, type, fn)) ?? 0) + 1);
    return origAdd.call(this, type, fn as EventListener, opts as AddEventListenerOptions);
  };
  proto.removeEventListener = function (this: EventTarget, type: string, fn: EventListenerOrEventListenerObject | null, opts?: unknown) {
    if (fn) live.delete(key(this, type, fn));
    return origRemove.call(this, type, fn as EventListener, opts as EventListenerOptions);
  };
  saved.push(() => {
    proto.addEventListener = origAdd;
    proto.removeEventListener = origRemove;
  });

  // --- a canvas that records what is drawn
  function makeCanvas(width = 800, height = 600) {
    const size = { w: width, h: height };
    const frames: Dot[][] = [];
    const calls = { clearRect: 0, setTransform: [] as number[][] };
    const ctx = {
      globalAlpha: 1,
      fillStyle: "#000",
      clearRect() {
        calls.clearRect++;
        frames.push([]);
      },
      beginPath() {},
      fill() {},
      setTransform(...a: number[]) {
        calls.setTransform.push(a);
      },
      arc(x: number, y: number, r: number) {
        (frames[frames.length - 1] ?? (frames[0] = [])).push({ x, y, r, alpha: ctx.globalAlpha, color: String(ctx.fillStyle) });
      },
    };
    const parent = document.createElement("div");
    const canvas = document.createElement("canvas");
    parent.appendChild(canvas);
    document.body.appendChild(parent);
    (canvas as unknown as { getContext: () => unknown }).getContext = () => ctx;
    canvas.getBoundingClientRect = () =>
      ({ left: 0, top: 0, right: size.w, bottom: size.h, x: 0, y: 0, width: size.w, height: size.h, toJSON() {} }) as DOMRect;
    return {
      canvas,
      parent,
      ctx,
      calls,
      setSize(w: number, h: number) {
        size.w = w;
        size.h = h;
      },
      lastFrame: () => frames[frames.length - 1] ?? [],
      frameCount: () => frames.length,
      remove: () => parent.remove(),
    };
  }

  /** For canvases created by something else (React): every canvas draws into a recorder and has a fixed on-screen size. */
  function patchCanvasPrototype(width = 800, height = 600) {
    const records = new WeakMap<HTMLCanvasElement, { frames: Dot[][]; ctx: Record<string, unknown> }>();
    const recordFor = (c: HTMLCanvasElement) => {
      let r = records.get(c);
      if (!r) {
        const frames: Dot[][] = [];
        const ctx: Record<string, unknown> = {
          globalAlpha: 1,
          fillStyle: "#000",
          clearRect() {
            frames.push([]);
          },
          beginPath() {},
          fill() {},
          setTransform() {},
          arc(x: number, y: number, rr: number) {
            (frames[frames.length - 1] ?? (frames[0] = [])).push({ x, y, r: rr, alpha: Number(ctx.globalAlpha), color: String(ctx.fillStyle) });
          },
        };
        r = { frames, ctx };
        records.set(c, r);
      }
      return r;
    };
    override(HTMLCanvasElement.prototype, "getContext", function (this: HTMLCanvasElement) {
      return recordFor(this).ctx;
    });
    override(HTMLCanvasElement.prototype, "getBoundingClientRect", () => ({ left: 0, top: 0, right: width, bottom: height, x: 0, y: 0, width, height, toJSON() {} }));
    return {
      lastFrame: (c: HTMLCanvasElement): Dot[] => recordFor(c).frames[recordFor(c).frames.length - 1] ?? [],
      frameCount: (c: HTMLCanvasElement) => recordFor(c).frames.length,
    };
  }

  const h = {
    makeCanvas,
    patchCanvasPrototype,
    /** Runs every pending animation frame callback once, at the given clock time. */
    flush(timeMs: number) {
      const pending = [...rafQueue];
      rafQueue.clear();
      for (const [, cb] of pending) cb(timeMs);
    },
    /** Runs n frames 16.667 ms apart, starting after `from`. Returns the last time used. */
    run(n: number, from = 0) {
      let t = from;
      for (let i = 0; i < n; i++) {
        t += 1000 / 60;
        h.flush(t);
      }
      return t;
    },
    pendingFrames: () => rafQueue.size,
    setReduced(v: boolean) {
      mql.matches = v;
      for (const fn of [...mqListeners]) fn();
    },
    setReducedQuietly(v: boolean) {
      mql.matches = v;
    },
    mediaListeners: () => mqListeners.size,
    io: () => FakeIO.all.filter((o) => !o.disconnected),
    ro: () => FakeRO.all.filter((o) => !o.disconnected),
    allIo: () => FakeIO.all,
    setHidden(v: boolean) {
      hidden = v;
      document.dispatchEvent(new Event("visibilitychange"));
    },
    setDpr(v: number) {
      (window as unknown as { devicePixelRatio: number }).devicePixelRatio = v;
    },
    fire(target: EventTarget, type: string, props: Record<string, unknown> = {}) {
      const e = new Event(type, { bubbles: true });
      Object.assign(e, props);
      target.dispatchEvent(e);
    },
    /** Listener types still registered. */
    liveTypes: () => [...live.keys()].map((k) => k.split("|")[1] as string).sort(),
    liveCount: () => live.size,
    resetListeners: () => live.clear(),
    restore() {
      for (const undo of saved.reverse()) undo();
      FakeIO.all = [];
      FakeRO.all = [];
      rafQueue.clear();
      vi.useRealTimers();
    },
  };
  return h;
}
