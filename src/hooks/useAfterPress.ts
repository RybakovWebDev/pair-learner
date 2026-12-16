import { useCallback, useEffect, useRef } from "react";

/** Runs something at once, or, while the mouse button or a finger is down, right after it comes up. For what may move the
 * page when a field loses the focus: the press that took the focus is on its way to a button, which would otherwise move
 * away from under it. */
export function useAfterPress() {
  const isDown = useRef(false);

  useEffect(() => {
    const down = () => (isDown.current = true);
    const up = () => (isDown.current = false);
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, []);

  return useCallback((action: () => void) => {
    if (!isDown.current) return action();
    const run = () => {
      window.removeEventListener("pointerup", run);
      window.removeEventListener("pointercancel", run);
      setTimeout(action); // after the click
    };
    window.addEventListener("pointerup", run);
    window.addEventListener("pointercancel", run);
  }, []);
}
