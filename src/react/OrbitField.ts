import { createElement, useImperativeHandle, useRef, type CSSProperties, type CanvasHTMLAttributes, type ReactElement, type Ref } from "react";
import type { Field, FieldOptions } from "orbit-field";
import { useOrbitField } from "./useOrbitField";

export interface OrbitFieldProps extends FieldOptions, Omit<CanvasHTMLAttributes<HTMLCanvasElement>, "children" | keyof FieldOptions> {
  /** Receives a handle with `pause`, `resume`, `update`, `destroy` and `running`. */
  fieldRef?: Ref<Field>;
  /** Skip the default inline styles (absolute, fills its parent, ignores the mouse) and style it yourself. */
  unstyled?: boolean;
}

const DEFAULT_STYLE: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  display: "block",
  pointerEvents: "none",
};

/**
 * A decorative animated background. Put it inside a positioned container (for example `position: relative`).
 * It is hidden from assistive technology and never takes mouse input; the cursor effect listens on the container.
 */
export function OrbitField(props: OrbitFieldProps): ReactElement {
  const {
    palette,
    density,
    ringShare,
    spring,
    damping,
    pointer,
    ripples,
    maxDpr,
    pointerTarget,
    reducedMotion,
    pauseWhenHidden,
    seed,
    fieldRef,
    unstyled,
    style,
    ...canvasProps
  } = props;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const handle = useOrbitField(canvasRef, { palette, density, ringShare, spring, damping, pointer, ripples, maxDpr, pointerTarget, reducedMotion, pauseWhenHidden, seed });
  useImperativeHandle(fieldRef, () => handle, [handle]);

  return createElement("canvas", {
    "aria-hidden": true,
    ...canvasProps,
    ref: canvasRef,
    style: unstyled ? style : { ...DEFAULT_STYLE, ...style },
  });
}
