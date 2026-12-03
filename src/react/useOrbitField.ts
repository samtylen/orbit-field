import { useEffect, useMemo, useRef, type RefObject } from "react";
import { createField, type Field, type FieldOptions } from "orbit-field";
import { definedOptions, replacePatch, sameValue } from "./sameOptions";

/**
 * Runs the animation on the canvas in `ref`. Creates it when the canvas mounts and destroys it when it unmounts
 * (safe in React Strict Mode). If `options` change, the running animation is updated; passing a new object with the
 * same contents on every render does nothing.
 *
 * Returns a stable handle with `pause`, `resume`, `update`, `destroy` and `running`. It is safe to call at any time,
 * even before mount or after unmount.
 */
export function useOrbitField(ref: RefObject<HTMLCanvasElement | null>, options: FieldOptions = {}): Field {
  const fieldRef = useRef<Field | null>(null);
  const appliedRef = useRef<FieldOptions | null>(null);
  const latest = useRef<FieldOptions>(options);
  latest.current = options;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const field = createField(canvas, latest.current);
    fieldRef.current = field;
    appliedRef.current = definedOptions(latest.current);
    return () => {
      field.destroy();
      fieldRef.current = null;
      appliedRef.current = null;
    };
  }, [ref]);

  // After every render: if the options really changed, update the running animation.
  useEffect(() => {
    const field = fieldRef.current;
    if (!field || appliedRef.current === null) return;
    const next = definedOptions(options);
    if (sameValue(appliedRef.current, next)) return;
    appliedRef.current = next;
    field.update(replacePatch(next));
  });

  return useMemo<Field>(
    () => ({
      pause: () => fieldRef.current?.pause(),
      resume: () => fieldRef.current?.resume(),
      update: (o: FieldOptions) => fieldRef.current?.update(o),
      destroy: () => fieldRef.current?.destroy(),
      get running() {
        return fieldRef.current?.running ?? false;
      },
    }),
    [],
  );
}
