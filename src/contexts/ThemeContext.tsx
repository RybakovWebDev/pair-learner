"use client";
import { createContext, ReactNode, useContext, useEffect, useSyncExternalStore } from "react";
import Cookies from "js-cookie";

import { BAR_COLORS, toTheme, type Theme } from "@/constants";

interface ThemeContextType {
  /** What was chosen; "auto" follows the device. */
  theme: Theme;
  /** The colours that show now. */
  shown: "light" | "dark";
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType>({ theme: "dark", shown: "dark", setTheme: () => {} });

const DEVICE_IS_LIGHT = "(prefers-color-scheme: light)";

function subscribeToDevice(onChange: () => void) {
  const query = window.matchMedia(DEVICE_IS_LIGHT);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

// The chosen theme is the attribute on <html>, which firstPaint.ts sets before anything is drawn.
const themeListeners = new Set<() => void>();

function subscribeToTheme(onChange: () => void) {
  themeListeners.add(onChange);
  return () => void themeListeners.delete(onChange);
}

const readTheme = () => toTheme(document.documentElement.getAttribute("data-color-theme") ?? undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = useSyncExternalStore<Theme>(subscribeToTheme, readTheme, () => "dark");
  const deviceIsLight = useSyncExternalStore(
    subscribeToDevice,
    () => window.matchMedia(DEVICE_IS_LIGHT).matches,
    () => false,
  );

  const setTheme = (next: Theme) => {
    // Everything takes the new colours at once. Otherwise whatever fades on hover or press would lag behind the page.
    const root = document.documentElement;
    root.setAttribute("data-theme-changes", "");
    requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute("data-theme-changes")));
    Cookies.set("color-theme", next, { expires: 1000 }); // firstPaint.ts reads it on the next load
    root.setAttribute("data-color-theme", next);
    themeListeners.forEach((onChange) => onChange());
  };

  const shown = theme === "auto" ? (deviceIsLight ? "light" : "dark") : theme;

  // The browser's own bar follows along.
  useEffect(() => {
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute("content", BAR_COLORS[shown]));
  }, [shown]);

  return <ThemeContext.Provider value={{ theme, shown, setTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
