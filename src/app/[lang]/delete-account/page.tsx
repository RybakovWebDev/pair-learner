import Page, { deleteAccountMetadata } from "@/site/pages/delete-account";

import { langFrom } from "@/i18n/params";

type Props = { params: Promise<{ lang: string }> };

export const generateMetadata = async ({ params }: Props) => deleteAccountMetadata(await langFrom(params));

export default async function Translated({ params }: Props) {
  return <Page lang={await langFrom(params)} />;
}
