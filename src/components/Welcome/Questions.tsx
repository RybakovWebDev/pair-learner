import { Link } from "@/i18n/navigation";
import { ChevronDown } from "react-feather";

import styles from "./Questions.module.css";

import Unfold from "../Unfold";

import { useI18n } from "@/i18n/I18n";
import { rich } from "@/i18n/rich";
import { msg } from "@/i18n/translate";
import { MAX_PAIRS } from "@/utils/fileUtils";

/** In two columns on a wide screen, and below each other on others. Marked parts (<link>) are links. */
const COLUMNS = [
  [
    {
      question: msg("How does the matching game work?"),
      answer: msg(
        "You see two columns of words in a mixed order. Tap a word on one side, then its match on the other. You can play 3 to 8 rows at a time, against the clock or without a timer.",
      ),
    },
    {
      question: msg("Which languages can I learn?"),
      answer: msg(
        "Any you like, because you add your own custom word pairs. It also works for other things that come in pairs, such as countries and capitals, or terms and short definitions.",
      ),
    },
    {
      question: msg("Can I import my own vocabulary list?"),
      answer: msg(
        "Yes. Choose a CSV or Excel file with two columns, the word and its translation. You can import up to {count} pairs at once, or add them one by one.",
      ),
    },
    {
      question: msg("Can I install it like an app?"),
      answer: msg(
        "Yes. On an iPhone or iPad, open the site in Safari, tap Share, then Add to Home Screen. On iOS, this also keeps words saved without an account from being cleared when you haven’t visited for a while.\n\nOn Android, open the site in Chrome, open the menu and choose Add to Home screen or Install app. On a computer, Chrome and Edge show Install in the address bar.\n\nIt then opens in its own window, but it’s still the website: it needs a connection, and words saved without an account stay in that browser.",
      ),
    },
    {
      question: msg("What are tags for?"),
      answer: msg(
        "They sort your word pairs the way you want. Create custom tags, such as “Food”, “Verbs” or “Spanish”, add them to your pairs, and then practice only the tags you pick. You can also combine tags to practice only the pairs that have all of them, such as Spanish verbs.",
      ),
    },
  ],
  [
    {
      question: msg("How is it different from flashcards?"),
      answer: msg(
        "Flashcards show one word at a time, and you decide whether you knew it. Here you find the right match among several words, and see at once whether it’s correct.",
      ),
    },
    {
      question: msg("Do I have to type every word pair myself?"),
      answer: msg(
        "No. You can choose one of the built-in starter packs, import a spreadsheet, or ask any AI assistant of your choice to create a list for you, on any topic and at any level.\n\nTo get a list from an AI assistant, open “Import a list” and tap “Copy prompt”: this copies a ready-made request. Paste it into a chat with your assistant and answer its questions. Then copy the list it writes, paste it into “Import a list” and check the words before you add them.",
      ),
    },
    {
      question: msg("Is it like the matching games in other language apps?"),
      answer: msg(
        "The idea is similar. If you’ve played the Match Madness mode in Duolingo, for example, you’ll know the two columns and the timer. The main difference is that you play with custom word pairs you add yourself. Pair Learner is an independent project and isn’t affiliated with Duolingo. <link>See how it compares with Match Madness</link>",
      ),
      link: "/match-madness-alternative",
    },
    {
      question: msg("Do I need an account?"),
      answer: msg(
        "No. Choose “Start without an account” and everything works in this browser, with your words kept on this device only. A free account saves them to the cloud, for this website, your other devices and the apps.",
      ),
    },
    {
      question: msg("Are there ads or tracking?"),
      answer: msg(
        "There are no ads, and Pair Learner doesn’t track you across other apps and websites. The website counts visits without cookies and without identifying you. Your words are never used for advertising. <link>Read the privacy policy</link>",
      ),
      link: "/privacy",
    },
    {
      question: msg("Is there AI in Pair Learner?"),
      answer: msg("No. Pair Learner has no AI in it and doesn’t send your words to any assistant."),
    },
  ],
];

/** The last card of the home page. The answers are on the page also while they're closed, so a search can find them. */
function Questions() {
  const { t } = useI18n();
  return (
    <section className={styles.card} aria-labelledby='questions-title'>
      <h2 id='questions-title' className={styles.title}>
        {t("FAQ")}
      </h2>
      <div className={styles.columns}>
        {COLUMNS.map((questions) => (
          <div key={questions[0].question}>
            {questions.map(({ question, answer, link }: { question: string; answer: string; link?: string }) => (
              <Unfold
                key={question}
                className={styles.item}
                summary={
                  <>
                    {t(question)}
                    <ChevronDown size={20} aria-hidden='true' />
                  </>
                }
              >
                {/* A blank line in an answer starts a new paragraph. */}
                {t(answer, { count: MAX_PAIRS })
                  .split("\n\n")
                  .map((paragraph, i) => (
                    <p key={i}>{rich(paragraph, { link: (text) => <Link href={link!}>{text}</Link> })}</p>
                  ))}
              </Unfold>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export default Questions;
