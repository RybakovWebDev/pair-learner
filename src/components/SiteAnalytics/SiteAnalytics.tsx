"use client";
import { Analytics } from "@vercel/analytics/next";

/** Counts page views, but not of links from emails: their addresses hold a one-time code. */
function SiteAnalytics() {
  return <Analytics beforeSend={(event) => (new URL(event.url).pathname.startsWith("/auth/") ? null : event)} />;
}

export default SiteAnalytics;
