"use client";
import { createContext, ReactNode, useContext, useState, useSyncExternalStore } from "react";
import Cookies from "js-cookie";

import type { Theme } from "@/constants";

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

export function ThemeProvider({ initialTheme, children }: { initialTheme: Theme; children: ReactNode }) {
  const [theme, setThemeState] = useState(initialTheme);
  const deviceIsLight = useSyncExternalStore(
    subscribeToDevice,
    () => window.matchMedia(DEVICE_IS_LIGHT).matches,
    () => false,
  );

  const setTheme = (next: Theme) => {
    setThemeState(next);
    Cookies.set("color-theme", next, { expires: 1000 }); // the server reads it on the next load
    document.documentElement.setAttribute("data-color-theme", next);
  };

  const shown = theme === "auto" ? (deviceIsLight ? "light" : "dark") : theme;

  return <ThemeContext.Provider value={{ theme, shown, setTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
