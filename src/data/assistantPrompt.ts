import { msg } from "@/i18n/translate";

/** A ready prompt for any AI assistant: fixed, in the page's language, so the assistant answers in it. It asks for a comma
 * and a code block because chat apps turn tabs into spaces when text is copied. */
export const ASSISTANT_PROMPT = msg(
  "I want to practice vocabulary in an app that imports word lists. First ask me which language I’m learning, which language I already know, the topic, my level and how many word pairs I want. Then reply with the list alone in one single code block, so I can copy all of it with one tap: one pair per line, first the word in the language I’m learning, then a comma, then its meaning in the language I know. No header, no numbering and no notes. No commas inside a word or phrase, and at most 35 characters on each side of the comma.",
);
