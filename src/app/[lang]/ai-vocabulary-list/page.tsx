import Page, { aiVocabularyListMetadata } from "@/site/pages/ai-vocabulary-list";

import { langFrom } from "@/i18n/params";

type Props = { params: Promise<{ lang: string }> };

export const generateMetadata = async ({ params }: Props) => aiVocabularyListMetadata(await langFrom(params));

export default async function Translated({ params }: Props) {
  return <Page lang={await langFrom(params)} />;
}
