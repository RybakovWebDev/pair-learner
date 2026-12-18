import Page, { privacyMetadata } from "@/site/pages/privacy";

export const metadata = privacyMetadata("en");

export default function English() {
  return <Page lang='en' />;
}
