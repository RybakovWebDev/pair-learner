import { CSSProperties } from "react";
import { msg } from "@/i18n/translate";
import { Edit, Globe, Linkedin, Play, Settings, User } from "react-feather";

/** The site's one address; `www.` leads here too. */
export const SITE_URL = "https://pairlearner.app";

export interface Pair {
  id: string;
  user_id: string;
  word1: string;
  word2: string;
  tag_ids: string[];
  created_at?: string;
}

export interface Tag {
  id: string;
  user_id: string;
  name: string;
  created_at?: string;
}

/** What the demo on the home page can be played with. Every word is there only once within its topic. */
const DEMO_WORDS = {
  Emoji: [["🔥", "💧"], ["😀", "😢"], ["🌞", "🌧️"], ["👍", "👎"], ["😈", "😇"], ["🔑", "🔒"], ["🍅", "🍏"], ["😼", "🐶"], ["🍔", "🍟"], ["💡", "🔌"]],
  German: [["Käse", "Cheese"], ["Schlüssel", "Key"], ["Löffel", "Spoon"], ["Grün", "Green"], ["Hund", "Dog"], ["Baum", "Tree"], ["Wasser", "Water"], ["Fenster", "Window"], ["Brot", "Bread"], ["Vogel", "Bird"]],
  Capitals: [["France", "Paris"], ["Japan", "Tokyo"], ["Italy", "Rome"], ["Spain", "Madrid"], ["Egypt", "Cairo"], ["Canada", "Ottawa"], ["Norway", "Oslo"], ["Greece", "Athens"], ["Kenya", "Nairobi"], ["Peru", "Lima"]],
  Science: [["Water", "H₂O"], ["Gold", "Au"], ["Iron", "Fe"], ["Silver", "Ag"], ["Salt", "NaCl"], ["Oxygen", "O₂"], ["Copper", "Cu"], ["Sodium", "Na"], ["Helium", "He"], ["Lead", "Pb"]],
} as const;

export type DemoTopic = keyof typeof DEMO_WORDS;
export const DEMO_TOPICS = Object.keys(DEMO_WORDS) as DemoTopic[];
/** The names on the demo's switch, translated where they're shown. */
export const DEMO_TOPIC_TITLES: Record<DemoTopic, string> = {
  Emoji: msg("Emoji"),
  German: msg("German"),
  Capitals: msg("Capitals"),
  Science: msg("Science"),
};

export const DEMO_PAIRS = Object.fromEntries(
  DEMO_TOPICS.map((topic) => [
    topic,
    DEMO_WORDS[topic].map(([word1, word2], i) => ({ id: `${topic}-${i}`, user_id: "demo", word1, word2, tag_ids: [] })),
  ]),
) as unknown as Record<DemoTopic, Pair[]>;

export const MENU_ITEMS = [
  { title: msg("Learn"), slug: "learn", href: "/learn", icon: <Play size={22} /> },
  { title: msg("Words"), slug: "words", href: "/edit", icon: <Edit size={22} /> },
  { title: msg("Account"), slug: "account", href: "/account", icon: <User size={22} /> },
  { title: msg("Settings"), slug: "settings", href: "/settings", icon: <Settings size={22} /> },
];

export const rowCountOptions = [3, 4, 5, 6, 7, 8];

interface ThemeColors extends CSSProperties {
  "--color-text": string;
  "--color-text-secondary": string;
  "--color-text-danger": string;
  /** Placeholders, and the icons inside text fields. */
  "--color-placeholder": string;
  "--color-underline": string;
  /** A link's underline on a card (the questions on the home page): in the dark theme the page's own would blend into it. */
  "--color-underline-on-card": string;
  "--color-background": string;
  "--color-background-highlight": string;
  "--color-background-highlight-win": string;
  "--color-background-highlight-fail": string;
  "--color-background-secondary": string;
  /** A button under the mouse: its background, on its way to the highlight it takes when pressed, and its outline. */
  "--color-hover": string;
  "--color-hover-border": string;
  /** The glowing outline of the card that the keyboard is on. */
  "--color-ring": string;
  /** The lines between the rows of a card: there to be felt more than seen. */
  "--color-divider": string;
  /** Switches that are on, the filled part of a slider, and the outline of a field that's being typed in. */
  "--color-control": string;
  /** Cards that hold settings; fields and buttons on them have the page's colour. */
  "--color-card": string;
  /** The chosen option of a switch, and the text on it: the theme turned around. */
  "--color-segment": string;
  "--color-on-segment": string;
  "--color-gradient-lightness": string;
  "--color-border-success": string;
  "--color-border-failure": string;
  "--color-sparkles": string;
  /** The face of a word button at rest. */
  "--color-word-button": string;
  /** A thin edge that keeps an emoji's outline visible on a button of nearly its own colour. */
  "--color-emoji-edge": string;
  /** How far matched words dim: more in the light theme, where a half-faded black word still looks like one in play. */
  "--opacity-matched": string;
}

export const LIGHT_COLORS: ThemeColors = {
  "--color-text": "hsl(0 0% 0%)",
  "--color-text-secondary": "hsl(0 0% 0%)",
  "--color-text-danger": "hsl(0, 100%, 40%)",
  "--color-placeholder": "hsla(0, 0%, 0%, 0.55)",
  "--color-underline": "0, 0, 0",
  "--color-underline-on-card": "hsl(183, 23%, 53%)",
  "--color-background": "hsl(186, 51%, 92%)",
  "--color-background-highlight": "hsl(183, 23%, 53%)",
  "--color-background-highlight-win": "hsl(128, 100%, 70%)",
  "--color-background-highlight-fail": "hsl(0, 100%, 67%)",
  "--color-background-secondary": "hsla(0, 0%, 0%, 0.45)",
  "--color-ring": "hsl(180, 80%, 38%)",
  "--color-hover": "color-mix(in srgb, var(--color-background-highlight) 22%, var(--color-background))",
  "--color-hover-border": "color-mix(in srgb, hsl(180, 90%, 32%) 50%, var(--color-background))",
  "--color-divider": "hsla(0, 0%, 0%, 0.12)",
  "--color-control": "hsl(180, 92%, 28%)",
  "--color-card": "hsl(0, 0%, 100%)",
  "--color-segment": "hsl(183, 50%, 28%)",
  "--color-on-segment": "hsl(0, 0%, 100%)",
  "--color-gradient-lightness": "92%",
  "--color-border-success": "hsl(0, 0%, 0%)",
  "--color-border-failure": "hsl(0, 0%, 0%)",
  "--color-sparkles": "hsl(47, 100%, 50%)",
  "--color-word-button": "hsl(0, 0%, 100%)",
  "--color-emoji-edge": "hsla(0, 0%, 0%, 0.45)",
  "--opacity-matched": "0.25",
};

export const DARK_COLORS: ThemeColors = {
  "--color-text": "hsl(0 0% 92%)",
  "--color-text-secondary": "hsl(0 0% 0%)",
  "--color-text-danger": "hsl(0, 100%, 70%)",
  "--color-placeholder": "hsla(0, 0%, 80%, 0.65)",
  "--color-underline": "250, 250, 250",
  "--color-underline-on-card": "hsl(184, 60%, 40%)",
  "--color-background": "hsl(186, 69%, 9%)",
  "--color-background-highlight": "hsl(186, 69%, 22%)",
  "--color-background-highlight-win": "hsl(186, 69%, 28%)",
  "--color-background-highlight-fail": "hsl(0, 50%, 22%)",
  "--color-background-secondary": "hsla(0, 0%, 80%, 0.45)",
  "--color-ring": "hsl(180, 85%, 72%)",
  "--color-hover": "color-mix(in srgb, var(--color-background-highlight) 78%, var(--color-background))",
  "--color-hover-border": "color-mix(in srgb, hsl(180, 70%, 58%) 50%, var(--color-background))",
  "--color-divider": "hsla(0, 0%, 100%, 0.12)",
  "--color-control": "hsl(186, 69%, 35%)",
  "--color-card": "hsl(186, 60%, 14%)",
  "--color-segment": "hsl(186, 50%, 60%)",
  "--color-on-segment": "hsl(0, 0%, 0%)",
  "--color-gradient-lightness": "8%",
  "--color-border-success": "hsl(120, 73%, 63%)",
  "--color-border-failure": "hsl(0, 100%, 63%)",
  "--color-sparkles": "hsl(47, 100%, 50%)",
  "--color-word-button": "hsl(186, 69%, 9%)",
  "--color-emoji-edge": "hsla(0, 0%, 100%, 0.45)",
  "--opacity-matched": "0.5",
};

/** "auto" follows the device. Dark is the default. */
export const THEMES = ["dark", "light", "auto"] as const;
export type Theme = (typeof THEMES)[number];

export const toTheme = (value: string | undefined): Theme => THEMES.find((theme) => theme === value) ?? "dark";

const declarations = (colors: ThemeColors, scheme: "light" | "dark") =>
  [...Object.entries(colors).map(([name, value]) => `${name}:${value}`), `color-scheme:${scheme}`].join(";");

/** The page colours as the browser's own bar wants them. */
export const BAR_COLORS = { light: "#e0f3f5", dark: "#072427" };

/** The colours of every theme as CSS, chosen by `data-color-theme` on <html>. The browser itself picks the colours for
 * "auto", so they're right from the first paint and follow the device while the page is open. */
export const THEME_CSS = [
  `html{${declarations(DARK_COLORS, "dark")}}`,
  `html[data-color-theme="light"]{${declarations(LIGHT_COLORS, "light")}}`,
  `@media (prefers-color-scheme:light){html[data-color-theme="auto"]{${declarations(LIGHT_COLORS, "light")}}}`,
].join("");

export const SOCIAL_LINKS = [
  {
    slug: "website",
    href: "https://www.rybakov.dev/",
    ariaLabelText: msg("Visit Andrey Rybakov's personal website"),
    icon: <Globe strokeWidth={1} />,
  },
  {
    slug: "linkedin",
    href: "https://www.linkedin.com/in/andrey-rybakov-webdev",
    ariaLabelText: msg("Visit Andrey Rybakov's LinkedIn profile"),
    icon: <Linkedin strokeWidth={1} />,
  },
];

export const supportEmail = "pairlearner.contact@gmail.com";

export const donationLinks = {
  paypal: "https://paypal.me/anryedit?country.x=GE&locale.x=en_US",
  kofi: "https://ko-fi.com/rybakov",
};
