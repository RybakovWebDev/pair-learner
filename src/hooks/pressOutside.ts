/** A press that moves further than this is a swipe (px). */
const STILL = 10;

/** Calls `then` after each click or tap anywhere outside `element`, but not after a swipe. Returns what stops it. */
export function onPressOutside(element: Element, then: () => void, isOff: () => boolean = () => false) {
  let start: { x: number; y: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const down = (e: PointerEvent) => {
    start = element.contains(e.target as Node) || isOff() ? null : { x: e.clientX, y: e.clientY };
  };
  const up = (e: PointerEvent) => {
    if (start && !(Math.hypot(e.clientX - start.x, e.clientY - start.y) > STILL)) {
      timer = setTimeout(then); // after the click, so that nothing moves away from under it
    }
    start = null;
  };
  const swiped = () => (start = null);

  document.addEventListener("pointerdown", down, true);
  document.addEventListener("pointerup", up, true);
  document.addEventListener("pointercancel", swiped, true);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("pointerdown", down, true);
    document.removeEventListener("pointerup", up, true);
    document.removeEventListener("pointercancel", swiped, true);
  };
}
