import { DEFAULT_LANG, pathIn, type Lang } from "./languages";
import { translate, type Messages, type Vars } from "./translate";

import de from "./messages/de.json";
import en from "./messages/en.json";
import es from "./messages/es.json";
import fr from "./messages/fr.json";
import it from "./messages/it.json";
import ja from "./messages/ja.json";
import ko from "./messages/ko.json";
import nl from "./messages/nl.json";
import pl from "./messages/pl.json";
import ptBR from "./messages/pt-BR.json";
import tr from "./messages/tr.json";
import uk from "./messages/uk.json";

/** Only on the server: a page gets just its own language's dictionary (see I18n.tsx). */
export const MESSAGES: Record<Lang, Messages> = { en, de, es, fr, it, ja, ko, nl, pl, "pt-BR": ptBR, tr, uk };

/** For what the server draws: pages, titles and descriptions. */
export function getI18n(lang: Lang = DEFAULT_LANG) {
  const messages = MESSAGES[lang];
  return {
    lang,
    messages,
    t: (text: string, vars?: Vars) => translate(lang, messages, text, vars),
    href: (path: string) => pathIn(lang, path),
  };
}
