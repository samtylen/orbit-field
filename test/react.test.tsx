import { StrictMode, act, createRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OrbitField, useOrbitField, type Field } from "../src/react";
import { installDom } from "./dom";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let dom: ReturnType<typeof installDom>;
let canvases: ReturnType<ReturnType<typeof installDom>["patchCanvasPrototype"]>;
let container: HTMLDivElement;
let root: Root;

const small = { small: 20, large: 20 };
const canvasEl = () => container.querySelector("canvas") as HTMLCanvasElement;

beforeEach(() => {
  dom = installDom();
  canvases = dom.patchCanvasPrototype(800, 600);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  dom.restore();
});

function render(ui: React.ReactElement) {
  act(() => root.render(ui));
}

describe("<OrbitField />", () => {
  it("renders one decorative canvas that fills its container and ignores the mouse", () => {
    render(<OrbitField seed={1} density={small} />);
    const c = canvasEl();
    expect(container.querySelectorAll("canvas")).toHaveLength(1);
    expect(c.getAttribute("aria-hidden")).toBe("true");
    expect(c.style.position).toBe("absolute");
    expect(c.style.pointerEvents).toBe("none");
    expect(c.style.width).toBe("100%");
  });

  it("passes className, id and other attributes through, and your style wins over the defaults", () => {
    render(<OrbitField className="bg-field" id="hero-field" style={{ opacity: 0.5, pointerEvents: "auto" }} data-testid="x" />);
    const c = canvasEl();
    expect(c.className).toBe("bg-field");
    expect(c.id).toBe("hero-field");
    expect(c.getAttribute("data-testid")).toBe("x");
    expect(c.style.opacity).toBe("0.5");
    expect(c.style.pointerEvents).toBe("auto");
    expect(c.style.position).toBe("absolute"); // defaults that were not overridden remain
  });

  it("'unstyled' leaves out the default styles", () => {
    render(<OrbitField unstyled style={{ width: 10 }} />);
    const c = canvasEl();
    expect(c.style.position).toBe("");
    expect(c.style.width).toBe("10px");
  });

  it("animates once mounted and stops completely when unmounted", () => {
    dom.resetListeners();
    render(<OrbitField seed={1} density={small} />);
    dom.run(3);
    expect(canvases.lastFrame(canvasEl())).toHaveLength(20);
    expect(dom.pendingFrames()).toBe(1);
    act(() => root.render(<div />));
    expect(dom.pendingFrames()).toBe(0);
    expect(dom.liveTypes()).toEqual([]);
    expect(dom.io()).toHaveLength(0);
    expect(dom.ro()).toHaveLength(0);
  });

  it("works in Strict Mode: exactly one live animation after mount, none after unmount", () => {
    dom.resetListeners();
    render(
      <StrictMode>
        <OrbitField seed={1} density={small} />
      </StrictMode>,
    );
    expect(dom.io()).toHaveLength(1);
    expect(dom.ro()).toHaveLength(1);
    expect(dom.pendingFrames()).toBe(1);
    act(() => root.render(<div />));
    expect(dom.pendingFrames()).toBe(0);
    expect(dom.liveTypes()).toEqual([]);
  });

  it("uses options given as props", () => {
    render(<OrbitField seed={1} density={{ small: 7, large: 7 }} />);
    dom.run(1);
    expect(canvases.lastFrame(canvasEl())).toHaveLength(7);
  });
});

describe("changing options", () => {
  it("a new object with the same contents on every render does not restart anything", () => {
    render(<OrbitField seed={1} density={{ small: 20, large: 20 }} palette={["#111", "#222"]} />);
    const created = dom.allIo().length;
    render(<OrbitField seed={1} density={{ small: 20, large: 20 }} palette={["#111", "#222"]} />);
    render(<OrbitField seed={1} density={{ small: 20, large: 20 }} palette={["#111", "#222"]} />);
    expect(dom.allIo().length).toBe(created);
  });

  it("a real change is applied to the running animation", () => {
    render(<OrbitField seed={1} density={small} />);
    dom.run(1);
    expect(canvases.lastFrame(canvasEl())).toHaveLength(20);
    render(<OrbitField seed={1} density={{ small: 9, large: 9 }} />);
    dom.run(1);
    expect(canvases.lastFrame(canvasEl())).toHaveLength(9);
  });

  it("removing a prop puts that option back to its default", () => {
    render(<OrbitField seed={1} density={{ small: 7, large: 7 }} />);
    dom.run(1);
    expect(canvases.lastFrame(canvasEl())).toHaveLength(7);
    render(<OrbitField seed={1} />);
    dom.run(1);
    expect(canvases.lastFrame(canvasEl())).toHaveLength(340); // default large count at 800 px wide
  });

  it("an element given as pointerTarget is compared by identity", () => {
    const a = document.createElement("section");
    const b = document.createElement("section");
    render(<OrbitField seed={1} density={small} pointerTarget={a} />);
    const created = dom.allIo().length;
    render(<OrbitField seed={1} density={small} pointerTarget={a} />);
    expect(dom.allIo().length).toBe(created);
    render(<OrbitField seed={1} density={small} pointerTarget={b} />);
    expect(dom.allIo().length).toBeGreaterThan(created);
  });
});

describe("handle", () => {
  it("fieldRef gives pause, resume and running", () => {
    const ref = createRef<Field>();
    render(<OrbitField seed={1} density={small} fieldRef={ref} />);
    expect(ref.current?.running).toBe(true);
    act(() => ref.current?.pause());
    expect(ref.current?.running).toBe(false);
    expect(dom.pendingFrames()).toBe(0);
    act(() => ref.current?.resume());
    expect(ref.current?.running).toBe(true);
  });

  it("is safe to use after the component is gone", () => {
    const ref = createRef<Field>();
    render(<OrbitField seed={1} density={small} fieldRef={ref} />);
    const handle = ref.current as Field;
    act(() => root.render(<div />));
    expect(() => {
      handle.pause();
      handle.resume();
      handle.update({ seed: 2 });
      handle.destroy();
    }).not.toThrow();
    expect(handle.running).toBe(false);
  });
});

describe("useOrbitField", () => {
  it("drives a canvas you render yourself, and follows state changes", () => {
    let setCount: (n: number) => void = () => {};
    function Mine() {
      const [n, set] = useState(20);
      setCount = set;
      const ref = createRef<HTMLCanvasElement>();
      const holder = useState(() => ref)[0];
      useOrbitField(holder, { seed: 1, density: { small: n, large: n } });
      return <canvas ref={holder} />;
    }
    render(<Mine />);
    dom.run(1);
    expect(canvases.lastFrame(canvasEl())).toHaveLength(20);
    act(() => setCount(11));
    dom.run(1);
    expect(canvases.lastFrame(canvasEl())).toHaveLength(11);
  });
});

describe("server rendering", () => {
  it("renders the canvas without starting any animation", () => {
    const html = renderToString(<OrbitField className="bg" />);
    expect(html).toContain("<canvas");
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('class="bg"');
    expect(dom.pendingFrames()).toBe(0);
    expect(dom.allIo()).toHaveLength(0);
  });
});
