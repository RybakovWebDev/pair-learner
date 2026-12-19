/** The cookie that says the site is used without an account ("Local only"), for `firstPaint.ts`: it then draws the pages
 * with a library before React runs. `LibraryContext` sets it. */
export const LOCAL_COOKIE = "pl-local";

/** Where the number of pairs at the last visit is kept (localStorage, `data/pairCount.ts`), also read by `firstPaint.ts`. */
export const PAIR_COUNT_KEY = "pl-pair-count";

/** Settings > Word Editor: whether the Words page shows "Starter packs" and "Import a list" (the app's names). Kept in
 * localStorage as `true` / `false`; `firstPaint.ts` reads them too, so a hidden button never shows for a moment. */
export const PACKS_KEY = "pl-show-starter-packs";
export const IMPORT_KEY = "pl-show-import";
