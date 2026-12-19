"use client";
import { useState } from "react";

import ImportList, { type ImportOutcome } from "./ImportList";
import StarterPacks from "./StarterPacks";

import type { Library } from "@/data/library";

export type StarterDestination = "packs" | "import";

interface StarterDialogsProps {
  /** Which of the two is open, if any. */
  destination: StarterDestination | null;
  library: Library | null;
  onClose: () => void;
  /** A list was saved (or broke off part way): what the import says, for the page to show. */
  onImported: (outcome: ImportOutcome) => void;
  /** Pairs or tags were added or removed by a pack. Told when it happens, and the page reads its words again. */
  onPacksChanged: () => void;
}

/** Starter packs and Import a list, opened from Learn and from Words on the library of that page. Each opening starts
 * afresh; while one closes, it stays as it was. */
function StarterDialogs({ destination, library, onClose, onImported, onPacksChanged }: StarterDialogsProps) {
  // Counted per opening, so each begins with nothing chosen or typed (the state is set while rendering, as React asks).
  const [opened, setOpened] = useState({ packs: 0, import: 0 });
  const [last, setLast] = useState<StarterDestination | null>(null);
  if (destination !== last) {
    setLast(destination);
    if (destination) setOpened({ ...opened, [destination]: opened[destination] + 1 });
  }
  if (!library) return null;
  return (
    <>
      {opened.packs > 0 && (
        <StarterPacks key={opened.packs} isOpen={destination === "packs"} library={library} onClose={onClose} onChanged={onPacksChanged} />
      )}
      {opened.import > 0 && (
        <ImportList key={opened.import} isOpen={destination === "import"} library={library} onClose={onClose} onImported={onImported} />
      )}
    </>
  );
}

export default StarterDialogs;
