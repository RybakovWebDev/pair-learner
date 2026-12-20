import { useMemo, useRef, useState } from "react";

import { entriesOf, loadTable, type Table } from "@/data/starter";
import type { StarterWords } from "@/site/starterWords";

/** The words a page was built with, in the language chosen to learn. Another language's words (the same concepts) come from
 * the starter packs' table, fetched when asked for; until they're here, and if they can't be had, the ones before stay. */
export function useStarterWords({ known, startsWith, entries: firstEntries }: StarterWords) {
  const [table, setTable] = useState<Table | null>(null);
  const [learning, setLearning] = useState(startsWith);
  // What the menu shows: the choice, also while its words are on their way.
  const [wanted, setWanted] = useState(startsWith);
  const latest = useRef(startsWith);
  const [failed, setFailed] = useState(false);

  // The same array as long as the language stays: a new one would deal a new board.
  const entries = useMemo(() => {
    if (learning === startsWith || !table) return firstEntries;
    const ids = new Set(firstEntries.map((entry) => entry.id));
    return entriesOf(table, { known, learning }).filter((entry) => ids.has(entry.id));
  }, [firstEntries, known, learning, startsWith, table]);

  const choose = (code: string) => {
    latest.current = code;
    setWanted(code);
    setFailed(false);
    if (code === startsWith) return setLearning(code);
    loadTable()
      .then((loaded) => {
        if (latest.current !== code) return;
        setTable(loaded);
        setLearning(code);
      })
      .catch(() => {
        if (latest.current !== code) return;
        latest.current = learning;
        setWanted(learning);
        setFailed(true);
      });
  };

  return { entries, learning, wanted, choose, failed };
}
