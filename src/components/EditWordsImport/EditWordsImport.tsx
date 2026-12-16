import { useRef, useState } from "react";
import { m, LazyMotion, AnimatePresence } from "framer-motion";

import styles from "./EditWordsImport.module.css";

import { Plus } from "react-feather";
import Spinner from "../Spinner";

import type { Pair } from "@/constants";
import { grouped, handleFileImport } from "@/utils/fileUtils";
import { AnimateChangeInHeight } from "@/utils/helpers";

interface EditWordsImportProps {
  user: any;
  tagsLoading: boolean;
  isAddingNewPair: boolean;
  searchQuery: string;
  isImporting: boolean;
  setIsImporting: (value: boolean) => void;
  /** Puts the imported pairs in the editor's list. */
  addImportedPairs: (imported: Pair[]) => void;
  scrollToSearch: () => void;
}

function EditWordsImport({
  user,
  tagsLoading,
  isAddingNewPair,
  searchQuery,
  isImporting,
  setIsImporting,
  addImportedPairs,
  scrollToSearch,
}: EditWordsImportProps) {
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ saved: number; total: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImport = () => {
    setImportSuccess("");
    setImportError("");
    fileInputRef.current?.click();
  };

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!user) {
      return;
    }
    setImportSuccess("");
    setImportError("");
    setIsImporting(true);

    const file = event.target.files?.[0];
    if (!file) {
      setIsImporting(false);
      return;
    }

    const result = await handleFileImport(file, user, (saved, total) => setProgress({ saved, total }));
    setProgress(null);

    if (result.insertedPairs?.length) {
      addImportedPairs(result.insertedPairs);
    }
    if (!result.success) {
      setImportError(result.error || "");
      setImportSuccess("");
    } else {
      setImportSuccess(result.successMessage);
      // Down to the new pairs, unless the message above them has more to say.
      if (!result.hasNotes && result.insertedPairs.length) {
        setTimeout(() => {
          scrollToSearch();
        }, 100);
      }
    }

    setIsImporting(false);
    event.target.value = "";
  };

  const loadFeatures = () => import("../../featuresMax").then((res) => res.default);

  return (
    <LazyMotion features={loadFeatures}>
      <div className={styles.importWrapper}>
        <p>
          You can also import a list of word pairs from a file. It has to be an Excel or CSV table formatted with two
          columns, where each row is a pair of words.
        </p>

        <input
          ref={fileInputRef}
          type='file'
          accept='.csv,.xlsx,.xls'
          onChange={handleFileSelect}
          style={{ display: "none" }}
          aria-label='Import word pairs from CSV or Excel file'
        />

        <m.button
          className={styles.importButton}
          initial={{ backgroundColor: "var(--color-background)" }}
          animate={{
            opacity: isAddingNewPair || Boolean(searchQuery) || isImporting ? 0.5 : 1,
          }}
          style={{
            pointerEvents: isAddingNewPair || Boolean(searchQuery) || isImporting ? "none" : "auto",
          }}
          whileTap={
            user && !isAddingNewPair && !isImporting ? { backgroundColor: "var(--color-background-highlight)" } : {}
          }
          onClick={handleImport}
          disabled={!user || tagsLoading || isAddingNewPair || Boolean(searchQuery) || isImporting}
        >
          <p>
            {progress?.saved
              ? `Importing ${grouped(progress.saved)} of ${grouped(progress.total)}`
              : isImporting
                ? "Importing..."
                : "Import word pairs"}
          </p>
          {isImporting ? <Spinner height='20px' width='20px' borderWidth='2px' /> : <Plus size={25} />}
        </m.button>

        <AnimateChangeInHeight className={styles.importMessageWrapper}>
          <AnimatePresence>
            {importError && (
              <m.p
                className={styles.errorMessage}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {importError}
              </m.p>
            )}
            {importSuccess && (
              <m.p
                className={styles.successMessage}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {importSuccess}
              </m.p>
            )}
          </AnimatePresence>
        </AnimateChangeInHeight>
      </div>
    </LazyMotion>
  );
}

export default EditWordsImport;
