"use client";
import styles from "./Settings.module.css";

import About from "./About";
import { Section, SectionCard, SectionNote, SectionRow } from "../Section";
import LanguageMenu from "../LanguageMenu";
import SegmentSwitch from "../SegmentSwitch";
import { useWordsTools } from "../Starter";
import Toggle from "../Toggle";

import type { Theme } from "@/constants";
import { useTheme } from "@/contexts/ThemeContext";
import { useGameOptions } from "@/hooks/useGameOptions";
import { useHydrated } from "@/hooks/useHydrated";
import { useI18n } from "@/i18n/I18n";
import { msg } from "@/i18n/translate";

const THEME_OPTIONS: { value: Theme; title: string }[] = [
  { value: "auto", title: msg("Automatic") },
  { value: "light", title: msg("Light") },
  { value: "dark", title: msg("Dark") },
];

/** How the site looks and how the game behaves. Everything here is kept in this browser only. */
function Settings() {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();

  return (
    <div className={styles.wrapper}>
      <h1>{t("Settings")}</h1>

      <Section title={t("Theme")}>
        <div className={styles.theme} data-by-css={!hydrated || undefined}>
          <SegmentSwitch label={t("Theme")} options={THEME_OPTIONS.map((option) => ({ ...option, title: t(option.title) }))} value={theme} onChange={setTheme} />
        </div>
      </Section>

      <Section title={t("Language")}>
        <SectionCard>
          <SectionRow dense>
            <LanguageMenu look='row' />
          </SectionRow>
        </SectionCard>
      </Section>

      <Section title={t("Game")}>
        <SectionCard>
          {hydrated ? (
            <GameOptions />
          ) : (
            // The saved choices are only known in the browser. Until then the same rows, unseen, keep exactly their room
            // (a placeholder of one height was shorter in most languages, and the About section moved, 2026-12-19).
            <div className={styles.unknown} aria-hidden='true' inert>
              <GameOptionsRows options={UNKNOWN_OPTIONS} />
            </div>
          )}
        </SectionCard>
      </Section>

      {/* As in the app: the two buttons of the Words page can be put away by someone who doesn't use them. */}
      <Section title={t("Word Editor")}>
        <SectionCard>
          {hydrated ? (
            <WordsTools />
          ) : (
            <div className={styles.unknown} aria-hidden='true' inert>
              <WordsToolsRows tools={UNKNOWN_TOOLS} />
            </div>
          )}
        </SectionCard>
        <div className={styles.under}>
          <SectionNote>{t("Buttons on the Words page. Learn always shows them while you have fewer than five pairs.")}</SectionNote>
        </div>
      </Section>

      <Section title={t("About")}>
        <About />
      </Section>
    </div>
  );
}

const GameOptions = () => <GameOptionsRows options={useGameOptions()} />;

const nothing = () => {};
/** The rows before the saved choices are known: all off, and nothing can be changed (they aren't seen either). */
const UNKNOWN_OPTIONS: ReturnType<typeof useGameOptions> = {
  endlessMode: false,
  setEndlessMode: nothing,
  fasterRefills: false,
  setFasterRefills: nothing,
  mixColumns: false,
  setMixColumns: nothing,
  showMistakes: false,
  setShowMistakes: nothing,
  showSparkles: false,
  setShowSparkles: nothing,
  fastAnimations: false,
  setFastAnimations: nothing,
};

const WordsTools = () => <WordsToolsRows tools={useWordsTools()} />;

const UNKNOWN_TOOLS: ReturnType<typeof useWordsTools> = {
  showsPacks: false,
  setShowsPacks: nothing,
  showsImport: false,
  setShowsImport: nothing,
};

function WordsToolsRows({ tools }: { tools: ReturnType<typeof useWordsTools> }) {
  const { t } = useI18n();
  return (
    <>
      <SectionRow dense>
        <Toggle labelText={t("Starter packs")} checked={tools.showsPacks} onChange={() => tools.setShowsPacks((on) => !on)} />
      </SectionRow>
      <SectionRow dense>
        <Toggle labelText={t("Import a list")} checked={tools.showsImport} onChange={() => tools.setShowsImport((on) => !on)} />
      </SectionRow>
    </>
  );
}

function GameOptionsRows({ options }: { options: ReturnType<typeof useGameOptions> }) {
  const { t } = useI18n();

  return (
    <>
      <SectionRow dense>
        <Toggle
          labelText={t("Endless mode")}
          note={t("Solved pairs are replaced while you play")}
          checked={options.endlessMode}
          onChange={() => options.setEndlessMode((on) => !on)}
        />
      </SectionRow>
      {/* Always here, so nothing below it moves: without endless mode it shows off and can't be changed. */}
      <SectionRow dense>
        <div className={styles.dependent} data-off={!options.endlessMode || undefined}>
          <Toggle
            labelText={t("Faster refills")}
            note={t("New pairs appear sooner when you’re running low on matches")}
            checked={options.endlessMode && options.fasterRefills}
            disabled={!options.endlessMode}
            onChange={() => options.setFasterRefills((on) => !on)}
          />
        </div>
      </SectionRow>
      <SectionRow dense>
        <Toggle
          labelText={t("Mix columns")}
          note={t("Either word of a pair can be on either side")}
          checked={options.mixColumns}
          onChange={() => options.setMixColumns((on) => !on)}
        />
      </SectionRow>
      <SectionRow dense>
        <Toggle
          labelText={t("Show mistake count")}
          checked={options.showMistakes}
          onChange={() => options.setShowMistakes((on) => !on)}
        />
      </SectionRow>
      <SectionRow dense>
        <Toggle
          labelText={t("Show sparkles")}
          checked={options.showSparkles}
          onChange={() => options.setShowSparkles((on) => !on)}
        />
      </SectionRow>
      <SectionRow dense>
        <Toggle
          labelText={t("Fast animations")}
          checked={options.fastAnimations}
          onChange={() => options.setFastAnimations((on) => !on)}
        />
      </SectionRow>
    </>
  );
}

export default Settings;
