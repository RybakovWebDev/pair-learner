import { Fragment, ReactNode } from "react";

/** A translated sentence with parts marked for a link or emphasis, `<link>here</link>`: each language puts them where its
 * grammar wants them. `parts` draws each marked part. */
export function rich(text: string, parts: Record<string, (chunk: string) => ReactNode>): ReactNode {
  const out: ReactNode[] = [];
  const pattern = /<(\w+)>(.*?)<\/\1>/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    out.push(text.slice(last, match.index));
    const draw = parts[match[1]];
    out.push(<Fragment key={out.length}>{draw ? draw(match[2]) : match[2]}</Fragment>);
    last = match.index + match[0].length;
  }
  out.push(text.slice(last));
  return out;
}
