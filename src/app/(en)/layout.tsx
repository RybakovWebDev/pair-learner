import { ReactNode } from "react";

import SiteLayout, { siteMetadata } from "@/site/SiteLayout";

export { viewport } from "@/site/SiteLayout";

// English: the addresses without a language (/learn). The others are in [lang].
export const metadata = siteMetadata("en");

export default function EnglishLayout({ children }: { children: ReactNode }) {
  return <SiteLayout lang='en'>{children}</SiteLayout>;
}
