import Page, { vocabularyListGameMetadata } from "@/site/pages/vocabulary-list-game";

export const metadata = vocabularyListGameMetadata("en");

export default function English() {
  return <Page lang='en' />;
}
