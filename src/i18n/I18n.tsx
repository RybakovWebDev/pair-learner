"use client";
import { createContext, ReactNode, useContext, useLayoutEffect, useMemo } from "react";

import { DEFAULT_LANG, pathIn, type Lang } from "./languages";
import { translate, type Messages, type T, type Vars } from "./translate";
import englishMessages from "./messages/en.json";

interface I18nValue {
  lang: Lang;
  t: T;
  /** The address of a page in this language. */
  href: (path: string) => string;
}

const english: I18nValue = {
  lang: DEFAULT_LANG,
  t: (text, vars) => translate(DEFAULT_LANG, englishMessages as Messages, text, vars),
  href: (path) => path,
};

const I18nContext = createContext<I18nValue>(english);

// For messages made outside of React, in the browser only (saving, importing, the game's rules): there is one language
// per page, as a new language is a new page. On the server those are never made.
let current = english;

/** Translates where React isn't, such as in the Word Editor's store. In the browser only. */
export const tr: T = (text, vars) => current.t(text, vars);

export function I18nProvider({ lang, messages, children }: { lang: Lang; messages: Messages; children: ReactNode }) {
  // The same functions as long as the language stays, so effects and memos that use them don't run again.
  const value = useMemo<I18nValue>(
    () => ({
      lang,
      t: (text: string, vars?: Vars) => translate(lang, messages, text, vars),
      href: (path: string) => pathIn(lang, path),
    }),
    [lang, messages],
  );
  useLayoutEffect(() => {
    current = value;
  });
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
