/** For what depends on being signed in, until that's known: both versions are on the page, and globals.css shows the one
 * that fits the cookie. Goes on the element as `data-if`. ("local", for what only "Local only" has, is set directly.) */
export const onlyIf = (who: "signed-in" | "signed-out", isUnknown: boolean) => (isUnknown ? who : undefined);
