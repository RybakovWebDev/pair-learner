import { BAR_COLORS, THEMES } from "@/constants";
import { IMPORT_KEY, LOCAL_COOKIE, PACKS_KEY, PAIR_COUNT_KEY } from "@/data/localMode";
import { DEFAULT_LANG, LANG_COOKIE, LANGUAGES, segmentOf } from "@/i18n/languages";

// Every visitor gets the same files, so the pages don't know the theme, the language chosen or who is signed in. This script
// is inside each page and runs before the browser draws anything. Someone who chose another language and comes to an
// English address (a link, a bookmark, a search result) goes on to the same page in theirs. Otherwise it puts the theme and
// whether someone is signed in on <html>, where the CSS finds them. React then takes over.

/** Where Supabase keeps the session (a long one is split into `.0`, `.1`, ...). */
const projectId = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split(".")[0];
const sessionCookie = `(?:^|; )sb-${projectId}-auth-token(?:\\.0)?=[^;]`;
/** "Local only": the site is used without an account (LibraryContext). */
const localCookie = `(?:^|; )${LOCAL_COOKIE}=1(?:;|$)`;
const themeCookie = `(?:^|; )color-theme=(${THEMES.join("|")})(?:;|$)`;

/** The choice of another language; English (chosen or not) stays where it is. */
const others = LANGUAGES.map((l) => l.code).filter((code) => code !== DEFAULT_LANG);
const langCookie = `(?:^|; )${LANG_COOKIE}=(${others.join("|")})(?:;|$)`;
/** Addresses with a language already (an explicit /de/... is never changed), and the pages only in English. */
const stays = `^/(?:${[...others.map(segmentOf), "auth", "error"].join("|")})(?:/|$)`;

export const FIRST_PAINT_SCRIPT = `(function () {
  try {
    var lang = (document.cookie.match(new RegExp(${JSON.stringify(langCookie)})) || [])[1];
    var path = location.pathname;
    if (lang && !new RegExp(${JSON.stringify(stays)}).test(path)) {
      location.replace("/" + lang.toLowerCase() + (path === "/" ? "" : path) + location.search + location.hash);
      return;
    }
  } catch (e) {}
  try {
    var html = document.documentElement;
    var theme = (document.cookie.match(new RegExp(${JSON.stringify(themeCookie)})) || [])[1] || "dark";
    html.setAttribute("data-color-theme", theme);
    var kind = null;
    if (new RegExp(${JSON.stringify(sessionCookie)}).test(document.cookie)) html.setAttribute("data-signed-in", ""), (kind = "cloud");
    else if (new RegExp(${JSON.stringify(localCookie)}).test(document.cookie)) html.setAttribute("data-local", ""), (kind = "local");
    // A library that had no pairs at the last visit (data/pairCount.ts): the Word Editor says so at once, not after rows of
    // placeholders.
    try {
      if (kind && JSON.parse(localStorage.getItem("${PAIR_COUNT_KEY}") || "{}")[kind] === 0) html.setAttribute("data-no-pairs", "");
    } catch (e) {}
    // Buttons of the Words page that were put away in Settings (Starter/wordsTools.ts) aren't drawn for a moment either.
    try {
      if (localStorage.getItem("${PACKS_KEY}") === "false") html.setAttribute("data-no-packs", "");
      if (localStorage.getItem("${IMPORT_KEY}") === "false") html.setAttribute("data-no-import", "");
    } catch (e) {}
    var isLight = theme === "light" || (theme === "auto" && matchMedia("(prefers-color-scheme: light)").matches);
    var bar = document.createElement("meta");
    bar.name = "theme-color";
    bar.content = isLight ? "${BAR_COLORS.light}" : "${BAR_COLORS.dark}";
    document.head.appendChild(bar);
  } catch (e) {}
  // Shows only the symbols of the tab bar when its names, each with its room, are wider than the bar (TabBar.module.css; at
  // the top, from 1000px, there is always room). TabBar calls it as soon as the bar is there, and whenever its width changes.
  window.__fitTabs = function (bar) {
    bar.removeAttribute("data-symbols-only");
    if (!bar.offsetWidth || !matchMedia("(max-width: 999.98px)").matches) return;
    var last = bar.lastElementChild;
    // 4px padding and 1px border, with half a pixel for rounding.
    if (last && last.getBoundingClientRect().right > bar.getBoundingClientRect().right - 4.5) bar.setAttribute("data-symbols-only", "");
  };
  try {
    // On a slow connection the page is there seconds before its scripts, and its buttons do nothing until then. The last
    // button tapped meanwhile is kept, and EarlyTaps presses it once React is there. React says when it listens itself (a
    // mark on the document); from then on this leaves every tap to it, so none is done twice. Links work without scripts.
    var early = function (e) {
      var keys = Object.keys(document);
      for (var i = 0; i < keys.length; i++) {
        if (keys[i].indexOf("_reactListening") === 0) return document.removeEventListener("click", early, true);
      }
      var button = e.target && e.target.closest && e.target.closest("button");
      if (!button || button.disabled) return;
      e.preventDefault();
      window.__earlyTap = { button: button, at: Date.now() };
    };
    document.addEventListener("click", early, true);
  } catch (e) {}
})()`;
