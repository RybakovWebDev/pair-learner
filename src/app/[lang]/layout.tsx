import { ReactNode } from "react";

import { DEFAULT_LANG, LANGUAGES, segmentOf } from "@/i18n/languages";
import { langFrom } from "@/i18n/params";
import SiteLayout, { siteMetadata } from "@/site/SiteLayout";

export { viewport } from "@/site/SiteLayout";

// Every language but English, each with its own addresses (/de/learn). Only these are made: anything else is not found.
export const dynamicParams = false;

export function generateStaticParams() {
  return LANGUAGES.filter(({ code }) => code !== DEFAULT_LANG).map(({ code }) => ({ lang: segmentOf(code) }));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return siteMetadata(await langFrom(params));
}

export default async function LanguageLayout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  return <SiteLayout lang={await langFrom(params)}>{children}</SiteLayout>;
}
