import { usePersistentState } from "./usePersistentState";

/** How the game behaves. Chosen on the Settings page, read by the Learn page, and kept in this browser only. */
export function useGameOptions() {
  const [endlessMode, setEndlessMode] = usePersistentState("pl-endless-mode", false);
  const [mixColumns, setMixColumns] = usePersistentState("pl-mix-columns", false);
  const [showMistakes, setShowMistakes] = usePersistentState("pl-show-mistakes", false);
  const [showSparkles, setShowSparkles] = usePersistentState("pl-show-sparkles", true);
  const [fastAnimations, setFastAnimations] = usePersistentState("pl-fast-animations", false);

  return {
    endlessMode,
    setEndlessMode,
    mixColumns,
    setMixColumns,
    showMistakes,
    setShowMistakes,
    showSparkles,
    setShowSparkles,
    fastAnimations,
    setFastAnimations,
  };
}
