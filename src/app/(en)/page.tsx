import Page, { homeMetadata } from "@/site/pages/home";

export const metadata = homeMetadata("en");

export default function English() {
  return <Page lang='en' />;
}
