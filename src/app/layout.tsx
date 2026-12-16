import { ReactNode } from "react";
import { cookies } from "next/headers";
import { Inter } from "next/font/google";
import { Viewport } from "next";
import { createClient } from "@/utils/supabase/server";
import { Analytics } from "@vercel/analytics/next";

import "./globals.css";

import { RefsProvider } from "@/contexts/RefsContext";

import Header from "@/components/Header";
import MotionPreferences from "@/components/MotionPreferences";

import { BAR_COLORS, THEME_CSS, toTheme } from "@/constants";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { UserProvider } from "@/contexts/UserContext";

const inter = Inter({
  weight: ["200", "300", "400", "600", "800"],
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  preload: false, // Apple's devices use their own font instead
});

export const metadata = {
  title: "Pair Learner",
  description:
    "Language learning memory game where you match word pairs. Create custom word pairs, organize with tags, and import word lists to practice any language.",
  openGraph: {
    title: "Pair Learner",
    description:
      "Language learning memory game where you match word pairs. Create custom word pairs, organize with tags, and import word lists to practice any language.",
    type: "website",
    locale: "en_US",
    url: "https://www.pairlearner.app",
    siteName: "Pair Learner",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    title: "Pair Learner",
    statusBarStyle: "default",
    capable: true,
  },
  keywords:
    "language learning, vocabulary practice, word pairs, memory game, flashcards, word matching, custom flashcards",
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
