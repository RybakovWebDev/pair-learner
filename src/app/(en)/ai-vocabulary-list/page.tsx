import Page, { aiVocabularyListMetadata } from "@/site/pages/ai-vocabulary-list";

export const metadata = aiVocabularyListMetadata("en");

export default function English() {
  return <Page lang='en' />;
}
