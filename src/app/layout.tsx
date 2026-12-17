import { ReactNode } from "react";
import { Inter } from "next/font/google";
import type { Metadata, Viewport } from "next";

import "./globals.css";

import { RefsProvider } from "@/contexts/RefsContext";

import Header from "@/components/Header";
import MotionPreferences from "@/components/MotionPreferences";
import SiteAnalytics from "@/components/SiteAnalytics";

import { SITE_URL, THEME_CSS } from "@/constants";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { UserProvider } from "@/contexts/UserContext";
import { FIRST_PAINT_SCRIPT } from "@/utils/firstPaint";
import { SCROLL_BACK_SCRIPT } from "@/utils/scrollBack";

const inter = Inter({
  weight: ["200", "300", "400", "600", "800"],
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  preload: false, // Apple's devices use their own font instead
});

/** Pages say their own title, description and canonical address. The preview of a shared link takes the first two from there, and
 * its picture is opengraph-image.png in this folder. */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Pair Learner",
  description:
    "A free word matching game with your own vocabulary. Add word pairs in any language, sort them with tags, or import a list from CSV or Excel.",
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Pair Learner",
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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The script changes <html> before React sees it, hence the `suppressHydrationWarning`.
    <html lang='en' className={inter.variable} data-color-theme='dark' suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
        <script dangerouslySetInnerHTML={{ __html: FIRST_PAINT_SCRIPT }} />
      </head>
      <body>
        <UserProvider>
          <RefsProvider>
            <ThemeProvider>
              <MotionPreferences>
                <Header />
                {children}
              </MotionPreferences>
            </ThemeProvider>
            <SiteAnalytics />
          </RefsProvider>
        </UserProvider>
        <script dangerouslySetInnerHTML={{ __html: SCROLL_BACK_SCRIPT }} />
      </body>
    </html>
  );
}
