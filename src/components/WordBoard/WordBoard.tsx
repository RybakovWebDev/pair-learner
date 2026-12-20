"use client";
import { ReactNode, Ref, useState } from "react";

import styles from "./WordBoard.module.css";

import PairList from "../PairList";
import Toggle from "../Toggle";

import type { Pair } from "@/constants";
import { useHydrated } from "@/hooks/useHydrated";
import { readPersisted } from "@/hooks/usePersistentState";
import { useI18n } from "@/i18n/I18n";

interface WordBoardProps {
  /** The same array as long as the words stay: a new one deals a new board. */
  pairs: Pair[];
  /** Above the board, in its card. */
  children?: ReactNode;
  ref?: Ref<HTMLElement>;
}

/** The game in a card with Endless mode, for the pages that people find in a search. */
function WordBoard({ pairs, children, ref }: WordBoardProps) {
  const { t } = useI18n();
  const [isEndless, setIsEndless] = useState(false);
  const hydrated = useHydrated();
  const fast = hydrated && readPersisted("pl-fast-animations", false);
  return (
    <section ref={ref} className={styles.card} aria-label={t("Try it here")}>
      {children}
      <PairList pairs={pairs} isGameRunning endlessMode={isEndless} fastAnimations={fast} />
      <div className={styles.endless}>
        <Toggle
          labelText={t("Endless mode")}
          note={t("Solved pairs are replaced while you play")}
          checked={isEndless}
          onChange={() => setIsEndless(!isEndless)}
        />
      </div>
    </section>
  );
}

export default WordBoard;
