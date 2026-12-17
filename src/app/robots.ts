import type { MetadataRoute } from "next";

import { SITE_URL } from "@/constants";

export const dynamic = "force-static"; // made once, when the site is built

/** Everything may be read: the pages that shouldn't be in a search say so themselves, which only works if they can be read. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
