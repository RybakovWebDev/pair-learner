import type { Lang } from "./languages";

// The text is its own key, in English, as in the app's catalog. A dictionary gives each text its translation; one with a
// number in it ({count}) can have a form for each plural category of the language (one, few, many, other). Text that a
// dictionary lacks stays English. Everything else in {braces} is filled in.

export type Translation = string | Partial<Record<Intl.LDMLPluralRule, string>>;
export type Messages = Record<string, Translation>;
export type Vars = Record<string, string | number>;

const fill = (text: string, lang: Lang, vars?: Vars) =>
  vars
    ? text.replace(/\{(\w+)\}/g, (all, name: string) => {
        const value = vars[name];
        if (value === undefined) return all;
        return typeof value === "number" ? value.toLocaleString(lang) : value;
      })
    : text;

export function translate(lang: Lang, messages: Messages, text: string, vars?: Vars) {
  const found = messages[text];
  if (typeof found === "string") return fill(found, lang, vars);
  if (found && typeof vars?.count === "number") {
    const form = found[new Intl.PluralRules(lang).select(vars.count)] ?? found.other;
    if (form) return fill(form, lang, vars);
  }
  return fill(text, lang, vars);
}

export type T = (text: string, vars?: Vars) => string;

/** Marks a text that is translated later, where it's shown (a constant's title, say): the catalog script finds it by this. */
export const msg = <Text extends string>(text: Text) => text;
