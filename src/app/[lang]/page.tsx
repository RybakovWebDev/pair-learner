import Page, { homeMetadata } from "@/site/pages/home";

import { langFrom } from "@/i18n/params";

type Props = { params: Promise<{ lang: string }> };

export const generateMetadata = async ({ params }: Props) => homeMetadata(await langFrom(params));

export default async function Translated({ params }: Props) {
  return <Page lang={await langFrom(params)} />;
}
