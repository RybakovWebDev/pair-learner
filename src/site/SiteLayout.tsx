import { ReactNode } from "react";
import { Inter } from "next/font/google";
import type { Metadata, Viewport } from "next";

import { I18nProvider } from "@/i18n/I18n";
import { LANGUAGES, localeOf, pathIn, type Lang } from "@/i18n/languages";
import { getI18n } from "@/i18n/server";

import "./globals.css";

import { RefsProvider } from "@/contexts/RefsContext";

import Header from "@/components/Header";
import MotionPreferences from "@/components/MotionPreferences";
import SiteAnalytics from "@/components/SiteAnalytics";

import { SITE_URL, THEME_CSS } from "@/constants";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { UserProvider } from "@/contexts/UserContext";
import { LibraryProvider } from "@/contexts/LibraryContext";
import EarlyTaps from "@/components/EarlyTaps";
import LibraryChoice from "@/components/LibraryChoice";
import { TourProvider } from "@/components/Tour";
import { FIRST_PAINT_SCRIPT } from "@/utils/firstPaint";
import { SCROLL_BACK_SCRIPT } from "@/utils/scrollBack";

const inter = Inter({
  weight: ["200", "300", "400", "600", "800"],
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  preload: false, // Apple's devices use their own font instead
});

/** What every page has; pages add their own title, description and address (`pageMetadata`). The preview of a shared link
 * takes those, and its picture is /opengraph-image.png. */
export function siteMetadata(lang: Lang): Metadata {
  const { t } = getI18n(lang);
  return {
    metadataBase: new URL(SITE_URL),
    title: "Pair Learner",
    description: t(
      "A free word matching game with your own vocabulary. Add word pairs in any language, sort them with tags, or import a list from CSV or Excel.",
    ),
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "48x48" },
        { url: "/icon.png", type: "image/png", sizes: "32x32" },
      ],
      apple: { url: "/apple-icon.png", sizes: "180x180" },
    },
    openGraph: {
      type: "website",
      locale: localeOf(lang),
      siteName: "Pair Learner",
      images: [{ url: "/opengraph-image.png", width: 1200, height: 630, type: "image/png", alt: t("Pair Learner, the matching game with your own words: Käse is matched with Cheese") }],
    },
    twitter: { card: "summary_large_image" },
    manifest: "/manifest.json",
    appleWebApp: {
      title: "Pair Learner",
      statusBarStyle: "default",
      capable: true,
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

/** A page's title and description, its address in this language, and the same page in the others (for search engines). */
export function pageMetadata(lang: Lang, path: string, metadata: Metadata & { index?: boolean }): Metadata {
  const { t } = getI18n(lang);
  const { index = true, ...rest } = metadata;
  if (typeof rest.title === "string") rest.title = t(rest.title);
  if (rest.description) rest.description = t(rest.description);
  const shared = { title: rest.title as string, description: rest.description ?? undefined };
  return {
    ...rest,
    alternates: index
      ? {
          canonical: pathIn(lang, path),
          languages: {
            ...Object.fromEntries(LANGUAGES.map(({ code }) => [code, pathIn(code, path)])),
            "x-default": path,
          },
        }
      : undefined,
    // (Each of these replaces the whole of the site's own, so what's kept is given again.)
    ...(index ? {} : { robots: { index: false } }),
    openGraph: { ...siteMetadata(lang).openGraph, ...shared, url: pathIn(lang, path) },
    twitter: { ...shared, card: "summary_large_image" },
  };
}

// The colour of the browser's own bar comes from firstPaint.ts: it depends on the chosen theme.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  // Says that the site has both. Safari's "Auto dark mode" (27.3) then shouldn't recolour the light theme of someone who chose
  // it here. Which one shows is up to THEME_CSS.
  colorScheme: "light dark",
};

/** The page around every page, in one language. */
export default function SiteLayout({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    // The script changes <html> before React sees it, hence the `suppressHydrationWarning`.
    <html lang={lang} className={inter.variable} data-color-theme='dark' suppressHydrationWarning>
      {/* The root layout of both trees of pages (app/(en) and app/[lang]), so it has the <head>. */}
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <head>
        <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
        <script dangerouslySetInnerHTML={{ __html: FIRST_PAINT_SCRIPT }} />
      </head>
      <body>
        <I18nProvider lang={lang} messages={getI18n(lang).messages}>
          <UserProvider>
            <LibraryProvider>
              <RefsProvider>
                <ThemeProvider>
                  <MotionPreferences>
                    <TourProvider>
                      <Header />
                      {children}
                      <LibraryChoice />
                    </TourProvider>
                  </MotionPreferences>
                </ThemeProvider>
                <SiteAnalytics />
              </RefsProvider>
            </LibraryProvider>
          </UserProvider>
        </I18nProvider>
        <EarlyTaps />
        <script dangerouslySetInnerHTML={{ __html: SCROLL_BACK_SCRIPT }} />
      </body>
    </html>
  );
}
