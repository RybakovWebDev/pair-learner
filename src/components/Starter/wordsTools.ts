import { IMPORT_KEY, PACKS_KEY } from "@/data/localMode";
import { usePersistentState } from "@/hooks/usePersistentState";

/** Settings > Word Editor: whether the Words page shows the two buttons (the app's keys). Learn always offers both while
 * the library has fewer than five pairs, so hiding them never hides the way in. */
export { IMPORT_KEY, PACKS_KEY };

export function useWordsTools() {
  const [showsPacks, setShowsPacks] = usePersistentState(PACKS_KEY, true);
  const [showsImport, setShowsImport] = usePersistentState(IMPORT_KEY, true);
  return { showsPacks, setShowsPacks, showsImport, setShowsImport };
}
