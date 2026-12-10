"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, m, Variants } from "framer-motion";
import { useRouter } from "next/navigation";

import styles from "./EditWords.module.css";

import EditWordsHelp from "../EditWordsHelp";
import EditWordsSectionSwitcher from "../EditWordsSectionSwitch";
import EditWordsTagsSection from "../EditWordsTagsSection";
import EditWordsSearch from "../EditWordsSearch";
import EditWordsPair from "../EditWordsPair";
import EditWordsPairSkeleton from "../EditWordsPairSkeleton";
import Spinner from "../Spinner";

import { useUserContext } from "@/contexts/UserContext";
import { useWordEditor } from "@/hooks/useWordEditor";
import { simpleFadeVariants } from "@/constants";
import EditWordsImport from "../EditWordsImport";
import EditWordsMainControls from "../EditWordsMainControls";

const loadFeatures = () => import("../../featuresMax").then((res) => res.default);

const tagsUlVariants: Variants = {
  hidden: {
    height: 0,
  },
  show: {
    height: "auto",
  },
  exit: {
    height: 0,
  },
};

const controlsVariants: Variants = {
  enabled: {
    opacity: 1,
    pointerEvents: "auto" as const,
  },
  disabled: {
    opacity: 0.5,
    pointerEvents: "none" as const,
  },
};

function EditWords() {
  const { user, loading } = useUserContext();
  const router = useRouter();

  const [currentSection, setCurrentSection] = useState<"words" | "tags">("words");
  const [showContent, setShowContent] = useState(true);
  const [isAnimatingSections, setIsAnimatingSections] = useState(false);
  const [pendingSection, setPendingSection] = useState<"words" | "tags" | null>(null);

  const searchInputRef = useRef<HTMLDivElement>(null);

  // Stable (it only reads the ref), so the editor hook can list it as a dependency.
  const scrollToSearch = useCallback(() => {
    setTimeout(() => {
      if (searchInputRef.current) {
        searchInputRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 300);
  }, []);

  const {
    pairs,
    setPairs,
    updatePairs,
    loadedPairs,
    totalCount,
    tags,
    setTags,
    tagsLoading,
    setTagsLoading,
    isImporting,
    setIsImporting,
    shakeEditButton,
    isAddingNewPair,
    editing,
    pairTagsOpened,
    confirmDelete,
    searchQuery,
    setSearchQuery,
    editedPair,
    errors,
    hasMore,
    setHasMore,
    lastPageFull,
    isSearching,
    setIsSearching,
    multipleSelection,
    selectedPairs,
    fetchError,
    setFetchError,
    fetchAndUpdateData,
    resetForSectionChange,
    handleMultipleSelection,
    handleMultipleDelete,
    handleTogglePairSelection,
    handleAdd,
    handleEditConfirm,
    handleEditStart,
    handleEditCancel,
    handleDeleteStart,
    handleConfirmDelete,
    handleCancelDelete,
    handleInputChange,
    handleKeyDown,
    handleDisabledInputClick,
    handlePairTagsOpen,
    handleTagToggle,
    handleLoadMore,
  } = useWordEditor(user, scrollToSearch);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/");
    }
  }, [user, loading, router]);

  const handleSectionChange = (section: "words" | "tags") => {
    if (section === currentSection || isAnimatingSections) return;

    setIsAnimatingSections(true);
    setShowContent(false);

    setPendingSection(section);

    setTimeout(() => {
      setCurrentSection(section);
      setTimeout(() => {
        setShowContent(true);
        setIsAnimatingSections(false);
        setPendingSection(null);
        resetForSectionChange();
      }, 50);
    }, 300);
  };

  // Fades the section in after switching between Words and Tags. Not on the first load: the search and buttons show
  // straight away (disabled until the list is ready) and skeleton rows hold the list's place. Compared with the last
  // shown section rather than a "first render" flag, which React's development mode would trip by running effects twice.
  const shownSection = useRef(currentSection);
  useEffect(() => {
    if (shownSection.current === currentSection) return;
    shownSection.current = currentSection;
    setShowContent(false);

    const timer = setTimeout(() => {
      setShowContent(true);
    }, 300);

    return () => clearTimeout(timer);
  }, [currentSection]);

  if (!user) {
    return <Spinner />;
  }

  return (
    <LazyMotion features={loadFeatures}>
      <section className={styles.wrapperMain}>
        <div className={styles.introWrapper}>
          <h1>Word Editor</h1>

          <EditWordsHelp />

          <EditWordsImport
            user={user}
            tagsLoading={tagsLoading}
            isAddingNewPair={isAddingNewPair}
            searchQuery={searchQuery}
            isImporting={isImporting}
            setIsImporting={setIsImporting}
            updatePairs={updatePairs}
            scrollToSearch={scrollToSearch}
          />
        </div>

        <EditWordsSectionSwitcher
          currentSection={isAnimatingSections && pendingSection ? pendingSection : currentSection}
          onSectionChange={handleSectionChange}
        />

        <AnimatePresence mode='popLayout'>
          {currentSection === "tags" ? (
            <m.div
              className={styles.sectionWrapper}
              key='tags-section'
              initial={{ opacity: 0 }}
              animate={{ opacity: showContent ? 1 : 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <EditWordsTagsSection
                user={user}
                tags={tags}
                setTags={setTags}
                updatePairs={updatePairs}
                tagsLoading={tagsLoading}
              />
            </m.div>
          ) : (
            <m.div
              className={styles.sectionWrapper}
              key='words-section'
              initial={{ opacity: 0 }}
              animate={{ opacity: showContent ? 1 : 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {showContent && (
                <>
                  <m.div
                    className={styles.mainControlsWrapper}
                    variants={simpleFadeVariants}
                    initial='hidden'
                    animate='show'
                  >
                    <EditWordsSearch
                      user={user}
                      tagsLoading={tagsLoading}
                      isImporting={isImporting}
                      isSearching={isSearching}
                      setIsSearching={setIsSearching}
                      searchQuery={searchQuery}
                      setSearchQuery={setSearchQuery}
                      setPairs={setPairs}
                      loadedPairs={loadedPairs}
                      setHasMore={setHasMore}
                      lastPageFull={lastPageFull}
                      searchInputRef={searchInputRef}
                    />

                    {!isSearching && (
                      <EditWordsMainControls
                        isAddingNewPair={isAddingNewPair}
                        tagsLoading={tagsLoading}
                        isImporting={isImporting}
                        searchQuery={searchQuery}
                        user={user}
                        multipleSelection={multipleSelection}
                        selectedPairs={selectedPairs}
                        handleMultipleSelection={handleMultipleSelection}
                        handleAdd={handleAdd}
                        handleMultipleDelete={handleMultipleDelete}
                      />
                    )}
                  </m.div>

                  {errors.new?.general && <p className={styles.errorMessage}>{errors.new.general}</p>}

                  {user ? (
                    // The skeleton fades out in place (popLayout takes it out of the flow) while the real rows fade in.
                    <div className={styles.listArea}>
                      <AnimatePresence mode='popLayout'>
                        {tagsLoading && !fetchError && (
                          <m.div
                            key='skeleton'
                            className={styles.skeletonWrapper}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.3 }}
                          >
                            <EditWordsPairSkeleton />
                          </m.div>
                        )}
                      </AnimatePresence>
                      {fetchError ? (
                        <m.div className={styles.errorWrapper} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                          <p className={styles.errorMessage}>
                            Failed to load your data. Please check your connection and try again.
                          </p>
                          <button
                            className={styles.retryButton}
                            onClick={() => {
                              setFetchError(false);
                              setTagsLoading(true);
                              fetchAndUpdateData();
                            }}
                          >
                            Retry
                          </button>
                        </m.div>
                      ) : tagsLoading ? null : isSearching ? (
                        <Spinner />
                      ) : pairs.length > 0 ? (
                        <m.ul className={styles.list} layout>
                          <AnimatePresence>
                            {pairs.map((p, index) => (
                              <EditWordsPair
                                key={p.key}
                                pair={p}
                                index={index}
                                totalCount={totalCount}
                                searchQuery={searchQuery}
                                tags={tags}
                                editing={editing}
                                editedPair={editedPair}
                                shakeEditButton={shakeEditButton}
                                pairTagsOpened={pairTagsOpened}
                                confirmDelete={confirmDelete}
                                errors={errors}
                                tagsUlVariants={tagsUlVariants}
                                controlsVariants={controlsVariants}
                                onEditStart={handleEditStart}
                                onEditConfirm={handleEditConfirm}
                                onEditCancel={handleEditCancel}
                                onDeleteStart={handleDeleteStart}
                                onDeleteConfirm={handleConfirmDelete}
                                onDeleteCancel={handleCancelDelete}
                                onPairTagsOpen={handlePairTagsOpen}
                                onTagToggle={handleTagToggle}
                                onInputChange={handleInputChange}
                                onKeyDown={handleKeyDown}
                                onDisabledInputClick={handleDisabledInputClick}
                                multipleSelection={multipleSelection}
                                isSelected={selectedPairs.includes(p.key)}
                                onToggleSelection={() => handleTogglePairSelection(p.key)}
                              />
                            ))}
                          </AnimatePresence>
                        </m.ul>
                      ) : tagsLoading ? (
                        <Spinner />
                      ) : (
                        <m.p
                          className={pairs.length !== 0 ? styles.noResultsMessage : styles.noPairsMessage}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                        >
                          {loadedPairs.length === 0 ? "No word pairs yet." : "No word pairs match your search."}
                        </m.p>
                      )}
                      {!tagsLoading && !searchQuery && hasMore && (
                        <m.button
                          className={styles.loadMoreButton}
                          initial={{ backgroundColor: "var(--color-background)" }}
                          animate={{ opacity: isAddingNewPair || isSearching ? 0.5 : 1 }}
                          style={{ pointerEvents: isAddingNewPair || isSearching ? "none" : "auto" }}
                          whileTap={
                            user && !isAddingNewPair ? { backgroundColor: "var(--color-background-highlight)" } : {}
                          }
                          onClick={handleLoadMore}
                          disabled={!user || tagsLoading || isAddingNewPair || isSearching}
                        >
                          <p>Load more pairs</p>
                          {isSearching && <Spinner height='20px' width='20px' borderWidth='2px' />}
                        </m.button>
                      )}
                    </div>
                  ) : (
                    <Spinner />
                  )}
                </>
              )}
            </m.div>
          )}
        </AnimatePresence>
      </section>
    </LazyMotion>
  );
}

export default EditWords;
