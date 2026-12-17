import { PointerEvent, useEffect, useRef, useState } from "react";

/** How long a finger keeps still before the button looks pressed: a swipe has usually moved by then. */
const TOUCH_DELAY = 35;
/** Moving further than this in that time means a swipe (px). */
const STILL = 3;
/** The pressed look stays at least this long, so the quickest tap is answered too. Words are tapped one after another, so it's
 * short, as in the app: a word is up again before the finger is at the next one. */
const MINIMUM_SHOWN = 50;

/** When a button should look pressed. Unlike `:active`, a swipe that starts on the button doesn't light it up, and a quick
 * tap always shows. Only the look: the button's own click does the work. */
export function usePress() {
  const [isPressed, setIsPressed] = useState(false);
  const touch = useRef({ x: 0, y: 0, isDown: false, shownAt: 0 });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = () => {
    touch.current.shownAt = Date.now();
    setIsPressed(true);
  };
  const after = (ms: number, action: () => void) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(action, ms);
  };
  const cancel = () => {
    touch.current.isDown = false;
    clearTimeout(timer.current);
    setIsPressed(false);
  };

  return {
    isPressed,
    handlers: {
      onPointerDown: (e: PointerEvent) => {
        if (e.button > 0) return;
        touch.current = { x: e.clientX, y: e.clientY, isDown: true, shownAt: 0 };
        if (e.pointerType === "touch") after(TOUCH_DELAY, show);
        else show();
      },
      onPointerMove: (e: PointerEvent) => {
        const { x, y, isDown, shownAt } = touch.current;
        if (isDown && !shownAt && Math.hypot(e.clientX - x, e.clientY - y) > STILL) cancel();
      },
      onPointerUp: () => {
        if (!touch.current.isDown) return;
        touch.current.isDown = false;
        if (!touch.current.shownAt) show();
        after(Math.max(0, MINIMUM_SHOWN - (Date.now() - touch.current.shownAt)), () => setIsPressed(false));
      },
      onPointerCancel: cancel, // the page started to scroll
      onPointerLeave: (e: PointerEvent) => {
        if (e.pointerType !== "touch") cancel();
      },
    },
  };
}
