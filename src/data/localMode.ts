/** The cookie that says the site is used without an account ("Local only"), for `firstPaint.ts`: it then draws the pages
 * with a library before React runs. `LibraryContext` sets it. */
export const LOCAL_COOKIE = "pl-local";

/** Where the number of pairs at the last visit is kept (localStorage, `data/pairCount.ts`), also read by `firstPaint.ts`. */
export const PAIR_COUNT_KEY = "pl-pair-count";
