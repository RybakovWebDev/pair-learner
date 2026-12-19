// @vitest-environment jsdom
//
// The Settings page: the theme and the game options, under the names the Learn page reads.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

// The page's About card asks whether there's a library (for "Replay the tour"), which looks at who is signed in: nobody
// here, and no database either.
vi.mock("@/utils/supabase/client", () => ({ supabase: {} }));

import Settings from "@/components/Settings";
import { THEME_CSS, toTheme } from "@/constants";
import { ThemeProvider } from "@/contexts/ThemeContext";

const open = () =>
  render(
    <ThemeProvider>
      <Settings />
    </ThemeProvider>,
  );
const radio = (name: string) => screen.getByRole("radio", { name }) as HTMLInputElement;
const toggle = (name: RegExp) => screen.getByRole("checkbox", { name }) as HTMLInputElement;

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-color-theme");
});
afterEach(() => cleanup());

it("is dark unless something else was chosen", () => {
  expect([undefined, "", "nonsense", "light", "auto"].map(toTheme)).toEqual(["dark", "dark", "dark", "light", "auto"]);
  open();
  expect(radio("Dark").checked).toBe(true);
});

it("changes the theme at once and remembers it", () => {
  open();
  for (const [name, value] of [["Light", "light"], ["Automatic", "auto"], ["Dark", "dark"]]) {
    fireEvent.click(radio(name));
    expect(radio(name).checked).toBe(true);
    expect(document.documentElement.getAttribute("data-color-theme")).toBe(value);
    expect(document.cookie).toContain(`color-theme=${value}`);
  }
});

it("leaves 'auto' to the browser: light only when the device asks for it", () => {
  expect(THEME_CSS).toMatch(/@media \(prefers-color-scheme:light\)\{html\[data-color-theme="auto"\]\{[^}]*color-scheme:light/);
});

it("offers Faster refills only with endless mode, and keeps the choice while it's off", () => {
  open();
  const faster = toggle(/Faster refills/);
  expect(faster.disabled).toBe(true);
  expect(faster.checked).toBe(false);
  fireEvent.click(toggle(/Endless mode/));
  expect(faster.disabled).toBe(false);
  fireEvent.click(faster);
  expect(localStorage.getItem("pl-faster-refills")).toBe("true");
  expect(faster.checked).toBe(true);
  fireEvent.click(toggle(/Endless mode/));
  expect([faster.disabled, faster.checked]).toEqual([true, false]); // shows off...
  expect(localStorage.getItem("pl-faster-refills")).toBe("true"); // ...and still knows the choice
  fireEvent.click(toggle(/Endless mode/));
  expect(faster.checked).toBe(true);
});

it("shows and saves the game options", () => {
  localStorage.setItem("pl-mix-columns", "true");
  open();
  expect(toggle(/Mix columns/).checked).toBe(true);
  expect(toggle(/Show sparkles/).checked).toBe(true);
  const saved = [
    [/Endless mode/, "pl-endless-mode", "true"],
    [/Mix columns/, "pl-mix-columns", "false"],
    [/Show mistake count/, "pl-show-mistakes", "true"],
    [/Show sparkles/, "pl-show-sparkles", "false"],
    [/Fast animations/, "pl-fast-animations", "true"],
  ] as const;
  for (const [name, key, value] of saved) {
    fireEvent.click(toggle(name));
    expect(localStorage.getItem(key)).toBe(value);
  }
});

// Settings > Word Editor, as in the app (19 December): whether the Words page shows its two buttons, under the app's names.
it("can hide Starter packs and Import a list on the Words page, and remembers it", () => {
  open();
  screen.getByRole("heading", { level: 2, name: "Word Editor" });
  screen.getByText("Buttons on the Words page. Learn always shows them while you have fewer than five pairs.");
  expect(toggle(/^Starter packs/).checked).toBe(true);
  expect(toggle(/^Import a list/).checked).toBe(true);
  fireEvent.click(toggle(/^Starter packs/));
  expect(JSON.parse(localStorage.getItem("pl-show-starter-packs")!)).toBe(false);
  expect(JSON.parse(localStorage.getItem("pl-show-import")!)).toBe(true);
  cleanup();
  open();
  expect(toggle(/^Starter packs/).checked).toBe(false);
});
