import Page, { settingsMetadata } from "@/site/pages/settings";

export const metadata = settingsMetadata("en");

export default function English() {
  return <Page lang='en' />;
}
