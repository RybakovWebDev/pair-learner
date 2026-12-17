import type { MetadataRoute } from "next";

import { SITE_URL } from "@/constants";

/** The pages that can be found in a search. The others need an account. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/match-madness-alternative", "/support", "/privacy"].map((path) => ({ url: `${SITE_URL}${path}` }));
}
