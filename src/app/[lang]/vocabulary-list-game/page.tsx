import Page, { vocabularyListGameMetadata } from "@/site/pages/vocabulary-list-game";

import { langFrom } from "@/i18n/params";

type Props = { params: Promise<{ lang: string }> };

export const generateMetadata = async ({ params }: Props) => vocabularyListGameMetadata(await langFrom(params));

export default async function Translated({ params }: Props) {
  return <Page lang={await langFrom(params)} />;
}
