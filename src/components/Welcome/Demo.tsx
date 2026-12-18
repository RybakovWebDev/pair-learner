"use client";
import { useMemo, useState } from "react";

import styles from "./Welcome.module.css";

import PairList from "../PairList";
import SegmentSwitch from "../SegmentSwitch";
import Toggle from "../Toggle";

import { DEMO_PAIRS, DEMO_TOPIC_TITLES, DEMO_TOPICS, type DemoTopic, type Pair } from "@/constants";
import { useI18n } from "@/i18n/I18n";
import type { T } from "@/i18n/translate";

/** The demo's words in the page's language, under the app's keys: the countries, capitals and substances, and the other side of
 * the German words (so the topic is "English" on a German page). A word a language doesn't have stays English. */
function inLanguage(topic: DemoTopic, pairs: Pair[], t: T): Pair[] {
  const word = (kind: string, english: string) => {
    const key = `demo.${kind}.${english.toLowerCase()}`;
    const found = t(key);
    return found === key ? english : found;
  };
  return pairs.map((pair) => {
    if (topic === "German") return { ...pair, word2: word("language", pair.word2) };
    if (topic === "Capitals") return { ...pair, word1: word("country", pair.word1), word2: word("city", pair.word2) };
    if (topic === "Science") return { ...pair, word1: word("substance", pair.word1) };
    return pair;
  });
}
import { useHydrated } from "@/hooks/useHydrated";
import { readPersisted, writePersisted } from "@/hooks/usePersistentState";

/** The game itself, with emojis or the words of a topic, to try before signing up. */
function Demo() {
  const { lang, t } = useI18n();
  const [topic, setTopic] = useState<DemoTopic>("Emoji");
  const [isEndless, setIsEndless] = useState(false);
  // The same words as long as the topic and the language stay: new ones would deal a new board.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `t` is new on each render, `lang` says when it changes
  const pairs = useMemo(() => inLanguage(topic, DEMO_PAIRS[topic], t), [topic, lang]);
  const hydrated = useHydrated();
  const fast = hydrated && readPersisted("pl-fast-animations", false);
  // Shared with the Settings page. Only the browser knows it, so the page itself says off.
  const [fasterChoice, setFasterChoice] = useState<boolean | null>(null);
  const faster = fasterChoice ?? (hydrated && readPersisted("pl-faster-refills", false));

  return (
    <section className={styles.demo} aria-label={t("Try it here")} data-tour='homeDemo'>
      <SegmentSwitch
        label={t("Topic")}
        options={DEMO_TOPICS.map((name) => ({ value: name, title: t(DEMO_TOPIC_TITLES[name]) }))}
        value={topic}
        onChange={setTopic}
        onCard
      />
      <PairList pairs={pairs} isGameRunning emojis endlessMode={isEndless} fastAnimations={fast} fasterRefills={isEndless && faster} />
      <div className={styles.endless}>
        <Toggle
          labelText={t("Endless mode")}
          note={t("Solved pairs are replaced while you play")}
          checked={isEndless}
          onChange={() => setIsEndless(!isEndless)}
        />
        {/* Slides out from under endless mode, and back at once when that goes off. Meanwhile it shows off and takes no taps. */}
        <div className={styles.reveal} data-open={isEndless || undefined} data-fast={fast || undefined} inert={!isEndless}>
          <div>
            <Toggle
              labelText={t("Faster refills")}
              note={t("New pairs appear sooner when you’re running low on matches")}
              checked={isEndless && faster}
              onChange={() => {
                writePersisted("pl-faster-refills", !faster);
                setFasterChoice(!faster);
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export default Demo;
