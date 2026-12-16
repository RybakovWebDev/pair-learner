import { describe, expect, it } from "vitest";

import { DARK_COLORS, LIGHT_COLORS } from "@/constants";

// The theme colours must stay readable: WCAG asks for a contrast of 4.5 for text, and 3 for outlines and icons.
type Color = [red: number, green: number, blue: number, alpha: number];

/** Reads `hsl(186, 51%, 92%)`, `hsl(0 0% 92%)` and `hsla(0, 0%, 80%, 0.45)`. */
function parse(value: string): Color {
  const numbers = value?.match(/[\d.]+/g)?.map(Number);
  if (!numbers || numbers.length < 3) throw new Error(`Not an hsl colour: ${value}`);
  const [hue, saturation, lightness, alpha = 1] = numbers;
  const [s, l] = [saturation / 100, lightness / 100];
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4), alpha];
}

function luminance([red, green, blue]: number[]) {
  const [r, g, b] = [red, green, blue].map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string) {
  const [front, back] = [parse(foreground), parse(background)];
  const seen = [0, 1, 2].map((i) => front[i] * front[3] + back[i] * (1 - front[3])); // what shows through
  const [a, b] = [luminance(seen), luminance(back)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const WHITE = "hsl(0, 0%, 100%)";
const FEATURE_TEXT = "hsl(0 0% 92%)"; // `.feature` in Welcome.module.css

describe.each([
  ["light", LIGHT_COLORS],
  ["dark", DARK_COLORS],
])("%s theme", (_theme, colors) => {
  const background = colors["--color-background"];

  it.each([
    ["text", colors["--color-text"], background],
    ["error messages", colors["--color-text-danger"], background],
    ["white text on the red delete buttons", WHITE, colors["--color-background-danger"]],
    ["placeholders", colors["--color-placeholder"], background],
    ["text on the homepage feature cards", FEATURE_TEXT, colors["--color-background-feature"]],
    ["the chosen option of a switch", colors["--color-on-segment"], colors["--color-segment"]],
    ["text on cards", colors["--color-text"], colors["--color-card"]],
    ["red text on cards", colors["--color-text-danger"], colors["--color-card"]],
    ["a word while it flashes as correct", colors["--color-text"], colors["--color-background-highlight-win"]],
  ])("%s: at least 4.5", (_what, foreground, behind) => {
    expect(contrast(foreground, behind)).toBeGreaterThanOrEqual(4.5);
  });

  it("outlines and switches that are off: at least 3", () => {
    expect(contrast(colors["--color-background-secondary"], background)).toBeGreaterThanOrEqual(3);
  });
});
