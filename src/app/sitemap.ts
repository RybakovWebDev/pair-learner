import type { MetadataRoute } from "next";

import { SITE_URL } from "@/constants";
import { LANGUAGES, pathIn } from "@/i18n/languages";

export const dynamic = "force-static"; // made once, when the site is built

/** The pages that can be found in a search, in every language, each naming its versions in the others. The other pages
 * need an account. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/match-madness-alternative", "/everyday-words", "/vocabulary-list-game", "/ai-vocabulary-list", "/support", "/privacy", "/delete-account"].flatMap((path) => {
    const languages = Object.fromEntries(LANGUAGES.map(({ code }) => [code, url(pathIn(code, path))]));
    return LANGUAGES.map(({ code }) => ({ url: url(pathIn(code, path)), alternates: { languages } }));
  });
}

/** The home page is the site's address itself, without a slash, as before. */
const url = (path: string) => `${SITE_URL}${path === "/" ? "" : path}`;
