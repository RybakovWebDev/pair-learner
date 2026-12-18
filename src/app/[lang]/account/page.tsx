import Page, { accountMetadata } from "@/site/pages/account";

import { langFrom } from "@/i18n/params";

type Props = { params: Promise<{ lang: string }> };

export const generateMetadata = async ({ params }: Props) => accountMetadata(await langFrom(params));

export default async function Translated({ params }: Props) {
  return <Page lang={await langFrom(params)} />;
}
