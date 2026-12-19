"use client";
import { ComponentProps, useMemo } from "react";
import NextLink from "next/link";
import { usePathname as useNextPathname, useRouter as useNextRouter } from "next/navigation";

import { useI18n } from "./I18n";
import { splitPath } from "./languages";

// Links and redirects stay in the page's language: "/learn" is /de/learn on a German page. Use these instead of Next.js's
// own everywhere on the site.

const inLang = (href: (path: string) => string, to: string) => (to.startsWith("/") ? href(to) : to);

/** No page is loaded ahead. Next.js does that for every link in view, and a page that was opened while its data was
 * still on the way stayed empty for good: the tab bar with nothing under it, until a reload (seen by the owner on an
 * iPhone, and in WebKit about 7 times in 8 with page data 1.5 s late and a tab tapped 2.5 s after opening, 2026-12-19).
 * A page's data is a few kB and is fetched when its link is tapped. */
export function Link({ href: to, prefetch = false, ...rest }: ComponentProps<typeof NextLink> & { href: string }) {
  const { href } = useI18n();
  return <NextLink href={inLang(href, to)} prefetch={prefetch} {...rest} />;
}

export function useRouter() {
  const router = useNextRouter();
  const { href } = useI18n();
  return useMemo(
    () => ({
      ...router,
      push: (to: string) => router.push(inLang(href, to)),
      replace: (to: string) => router.replace(inLang(href, to)),
    }),
    [router, href],
  );
}

/** The page's address without its language: "/learn" on /de/learn too. */
export function usePathname() {
  return splitPath(useNextPathname() ?? "/").path; // (none outside of a page, as in the component tests)
}
