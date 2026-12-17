import type { MetadataRoute } from "next";

import { SITE_URL } from "@/constants";

export const dynamic = "force-static"; // made once, when the site is built

/** The pages that can be found in a search. The others need an account. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/match-madness-alternative", "/support", "/privacy"].map((path) => ({ url: `${SITE_URL}${path}` }));
}
