"use client";
import { useState } from "react";

import styles from "./Welcome.module.css";

import PairList from "../PairList";
import SegmentSwitch from "../SegmentSwitch";
import Toggle from "../Toggle";

import { DEMO_PAIRS, DEMO_TOPICS, type DemoTopic } from "@/constants";
import { useHydrated } from "@/hooks/useHydrated";
import { readPersisted } from "@/hooks/usePersistentState";

/** The game itself, with emojis or the words of a topic, to try before signing up. */
function Demo() {
  const [topic, setTopic] = useState<DemoTopic>("Emoji");
  const [isEndless, setIsEndless] = useState(false);
  const fast = useHydrated() && readPersisted("pl-fast-animations", false);

  return (
    <section className={styles.demo} aria-label='Try it here'>
      <SegmentSwitch
        label='Topic'
        options={DEMO_TOPICS.map((name) => ({ value: name, title: name }))}
        value={topic}
        onChange={setTopic}
        onCard
      />
      <PairList pairs={DEMO_PAIRS[topic]} isGameRunning emojis endlessMode={isEndless} fastAnimations={fast} />
      <div className={styles.endless}>
        <Toggle
          labelText='Endless mode'
          note='Solved pairs are replaced while you play'
          checked={isEndless}
          onChange={() => setIsEndless(!isEndless)}
        />
      </div>
    </section>
  );
}

export default Demo;
