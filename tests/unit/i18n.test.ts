import { describe, expect, it } from "vitest";

import { STARTER_TOPICS } from "@/data/starter";
import { catalog } from "@/i18n/catalog";
import { DEFAULT_LANG, LANGUAGES, pathIn, splitPath, type Lang } from "@/i18n/languages";
import { MESSAGES } from "@/i18n/server";
import { translate, type Translation } from "@/i18n/translate";

// Every text on the site has a translation in every language, and each translation keeps what the code fills in: the
// {variables}, the <link>…</link> parts, and a form for each plural category of its language.

const texts = [...catalog().keys()];
const others = LANGUAGES.map((l) => l.code).filter((code) => code !== DEFAULT_LANG);

const variables = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
const tags = (text: string) => (text.match(/<\/?\w+>/g) ?? []).sort();
const forms = (translation: Translation) => (typeof translation === "string" ? [translation] : Object.values(translation));

describe("the catalog", () => {
  it("finds the site's texts", () => {
    expect(texts.length).toBeGreaterThan(300);
    expect(texts).toContain("Start learning");
    expect(texts).toContain("No pairs with these tags");
  });

  it("English has only plural forms and the headline's comma", () => {
    for (const [key, value] of Object.entries(MESSAGES.en)) {
      expect(texts, key).toContain(key);
      if (key !== "headline.comma") expect(Object.keys(value).sort(), key).toEqual(["one", "other"]);
    }
  });
});

describe.each(others)("%s", (lang: Lang) => {
  const messages = MESSAGES[lang];
  const categories = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;

  it("has every text", () => {
    expect(texts.filter((text) => !(text in messages))).toEqual([]);
  });

  it("has nothing the site no longer uses", () => {
    const byKey = (key: string) => key.startsWith("demo.") || key.startsWith("starter.");
    expect(Object.keys(messages).filter((key) => !texts.includes(key) && !byKey(key))).toEqual([]);
  });

  it("keeps the variables and marked parts", () => {
    for (const text of texts) {
      if (text === "headline.comma") continue;
      for (const form of forms(messages[text] ?? text)) {
        expect(variables(form), `${text} → ${form}`).toEqual(variables(text));
        expect(tags(form), `${text} → ${form}`).toEqual(tags(text));
      }
    }
  });

  // Someone reading how to delete their account looks for exactly these words on the Account page.
  it("names the Account page's buttons as they are on it, on the page about deleting an account", () => {
    const quoted = {
      "Open Account and tap “Delete my account”. You can choose to keep your words on your device.": ["Account", "Delete my account"],
      "Sign in, open <link>Account</link> and choose “Delete my account”.": ["Account", "Delete my account"],
      "Open Account and choose “Delete all word pairs” or “Delete all tags”. Your account stays.": ["Account", "Delete all word pairs", "Delete all tags"],
      "The page <link>Delete your Pair Learner account</link> shows every way to delete the account, including by email if you can’t sign in.": ["Delete your Pair Learner account"],
    };
    for (const [text, names] of Object.entries(quoted)) for (const name of names) expect(messages[text], text).toContain(messages[name]);
  });

  // A form for each category the counts on the site can need (0 to 5,000). French, Spanish, Italian and Portuguese also have
  // "many", for a million and more: without it, "other" is used, as in the app.
  const needed = [...new Set(Array.from({ length: 5001 }, (_, n) => new Intl.PluralRules(lang).select(n)))].sort();

  it("gives plurals a form for each of the language's categories", () => {
    for (const [key, value] of Object.entries(messages)) {
      if (typeof value === "string") continue;
      expect(key, key).toContain("{count}");
      expect(categories, key).toEqual(expect.arrayContaining(Object.keys(value)));
      expect(Object.keys(value), key).toEqual(expect.arrayContaining(needed));
    }
  });

  // Looked up by key, as the demo's words: the starter packs' tags (short enough for a tag) and "Added", which the app
  // says differently for one pair and for several.
  it("has the starter packs' tag names and \"Added\"", () => {
    const keys = Object.keys(messages).filter((key) => key.startsWith("starter."));
    expect(keys.sort()).toEqual(
      ["starter.added.pair", "starter.added.pairs", ...STARTER_TOPICS.map((topic) => `starter.tag.${topic}`)].sort(),
    );
    for (const topic of STARTER_TOPICS) expect((messages[`starter.tag.${topic}`] as string).length, topic).toBeLessThanOrEqual(15);
  });

  it("has the demo's words", () => {
    expect(Object.keys(messages).filter((key) => key.startsWith("demo.")).length).toBe(40);
  });
});

describe("translate", () => {
  const messages = { "{count} matches": { one: "{count} Treffer", other: "{count} Treffer!" }, Hello: "Hallo {name}" };

  it("picks the plural form and formats the number for the language", () => {
    expect(translate("de", messages, "{count} matches", { count: 1 })).toBe("1 Treffer");
    expect(translate("de", messages, "{count} matches", { count: 5000 })).toBe("5.000 Treffer!");
    expect(translate("en", {}, "{count} matches", { count: 5000 })).toBe("5,000 matches");
  });

  it("fills in variables, and keeps English for a missing text", () => {
    expect(translate("de", messages, "Hello", { name: "Ana" })).toBe("Hallo Ana");
    expect(translate("de", messages, "Bye {name}", { name: "Ana" })).toBe("Bye Ana");
  });
});

describe("addresses", () => {
  it("English has none, the others a prefix", () => {
    expect(pathIn("en", "/learn")).toBe("/learn");
    expect(pathIn("de", "/")).toBe("/de");
    expect(pathIn("pt-BR", "/learn")).toBe("/pt-br/learn");
  });

  it("splits a language from its address", () => {
    expect(splitPath("/pt-br/learn")).toEqual({ lang: "pt-BR", path: "/learn" });
    expect(splitPath("/de")).toEqual({ lang: "de", path: "/" });
    expect(splitPath("/learn")).toEqual({ lang: "en", path: "/learn" });
    expect(splitPath("/en/learn")).toEqual({ lang: "en", path: "/en/learn" });
  });
});
