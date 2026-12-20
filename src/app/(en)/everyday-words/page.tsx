import Page, { everydayWordsMetadata } from "@/site/pages/everyday-words";

export const metadata = everydayWordsMetadata("en");

export default function English() {
  return <Page lang='en' />;
}
