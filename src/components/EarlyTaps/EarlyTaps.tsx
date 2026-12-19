"use client";
import { useEffect } from "react";

/** How long a tap made before the scripts came is still worth doing (slow 3G took 7.5 s, 2026-12-19). */
const KEPT_FOR = 15_000;

declare global {
  interface Window {
    __earlyTap?: { button: HTMLButtonElement; at: number };
  }
}

/** Whether React has taken over this element: it marks each one it hydrates. The page can hydrate after the layout. */
const isHydrated = (element: Element) => Object.keys(element).some((key) => key.startsWith("__reactProps$"));

/** Presses the button that was tapped before React was there (`firstPaint.ts` keeps it): on a slow connection the page
 * shows seconds before its scripts, and that tap did nothing. It waits until React has taken over that button. */
function EarlyTaps() {
  useEffect(() => {
    // Taken only when pressed: in development React runs this twice, and the first run is cleaned up at once.
    const tap = window.__earlyTap;
    if (!tap) return;
    let frame = 0;
    const press = () => {
      const { button, at } = tap;
      if (window.__earlyTap !== tap) return;
      if (Date.now() - at > KEPT_FOR || !button.isConnected) {
        delete window.__earlyTap;
        return;
      }
      if (!isHydrated(button)) {
        frame = requestAnimationFrame(press);
        return;
      }
      delete window.__earlyTap;
      if (!button.disabled) button.click();
    };
    frame = requestAnimationFrame(press);
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}

export default EarlyTaps;
