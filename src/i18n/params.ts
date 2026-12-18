import { notFound } from "next/navigation";

import { DEFAULT_LANG, langOfSegment, type Lang } from "./languages";

/** The language of a page under [lang]. English has no prefix, so /en/... is not found, as any other unknown one. */
export async function langFrom(params: Promise<{ lang: string }>): Promise<Lang> {
  const lang = langOfSegment((await params).lang);
  if (!lang || lang === DEFAULT_LANG) notFound();
  return lang;
}

