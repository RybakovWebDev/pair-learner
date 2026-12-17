import { ReactNode } from "react";
import { cookies } from "next/headers";
import { Inter } from "next/font/google";
import type { Metadata, Viewport } from "next";
import { createClient } from "@/utils/supabase/server";
import { Analytics } from "@vercel/analytics/next";

import "./globals.css";

import { RefsProvider } from "@/contexts/RefsContext";

import Header from "@/components/Header";
import MotionPreferences from "@/components/MotionPreferences";

import { BAR_COLORS, SITE_URL, THEME_CSS, toTheme } from "@/constants";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { UserProvider } from "@/contexts/UserContext";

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

const readTheme = async () => toTheme((await cookies()).get("color-theme")?.value);

/** The browser's own bar gets the page's colour: that of the chosen theme, which needn't be the device's. */
export async function generateViewport(): Promise<Viewport> {
  const theme = await readTheme();
  return {
    width: "device-width",
    initialScale: 1,
    maximumScale: 5,
    viewportFit: "cover",
    // Says that the site has both. Safari's "Auto dark mode" (27.3) then shouldn't recolour the light theme of someone who chose
    // it here. Which one shows is up to THEME_CSS.
    colorScheme: "light dark",
    themeColor:
      theme === "auto"
        ? [
            { media: "(prefers-color-scheme: light)", color: BAR_COLORS.light },
            { media: "(prefers-color-scheme: dark)", color: BAR_COLORS.dark },
          ]
        : BAR_COLORS[theme],
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = await readTheme();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <html lang='en' className={inter.variable} data-color-theme={theme}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
      </head>
      <body>
        <UserProvider initialUser={user}>
          <RefsProvider>
            <ThemeProvider initialTheme={theme}>
              <MotionPreferences>
                <Header />
                {children}
              </MotionPreferences>
            </ThemeProvider>
            <Analytics />
          </RefsProvider>
        </UserProvider>
      </body>
    </html>
  );
}
