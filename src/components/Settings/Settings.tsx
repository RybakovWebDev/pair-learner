"use client";
import styles from "./Settings.module.css";

import About from "./About";
import { Section, SectionCard, SectionRow } from "../Section";
import SegmentSwitch from "../SegmentSwitch";
import Toggle from "../Toggle";

import type { Theme } from "@/constants";
import { useTheme } from "@/contexts/ThemeContext";
import { useGameOptions } from "@/hooks/useGameOptions";
import { useHydrated } from "@/hooks/useHydrated";

const THEME_OPTIONS: { value: Theme; title: string }[] = [
  { value: "auto", title: "Automatic" },
  { value: "light", title: "Light" },
  { value: "dark", title: "Dark" },
];

/** How the site looks and how the game behaves. Everything here is kept in this browser only. */
function Settings() {
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();

  return (
    <div className={styles.wrapper}>
      <h1>Settings</h1>

      <Section title='Theme'>
        <div className={styles.theme} data-by-css={!hydrated || undefined}>
          <SegmentSwitch label='Theme' options={THEME_OPTIONS} value={theme} onChange={setTheme} />
        </div>
      </Section>

      <Section title='Game'>
        <SectionCard>{hydrated ? <GameOptions /> : <div className={styles.placeholder} />}</SectionCard>
      </Section>

      <Section title='About'>
        <About />
      </Section>
    </div>
  );
}

function GameOptions() {
  const options = useGameOptions();

  return (
    <>
      <SectionRow dense>
        <Toggle
          labelText='Endless mode'
          note='Solved pairs are replaced while you play'
          checked={options.endlessMode}
          onChange={() => options.setEndlessMode((on) => !on)}
        />
      </SectionRow>
      <SectionRow dense>
        <Toggle
          labelText='Mix columns'
          note='Either word of a pair can be on either side'
          checked={options.mixColumns}
          onChange={() => options.setMixColumns((on) => !on)}
        />
      </SectionRow>
      <SectionRow dense>
        <Toggle
          labelText='Show mistake count'
          checked={options.showMistakes}
          onChange={() => options.setShowMistakes((on) => !on)}
        />
      </SectionRow>
      <SectionRow dense>
        <Toggle
          labelText='Show sparkles'
          checked={options.showSparkles}
          onChange={() => options.setShowSparkles((on) => !on)}
        />
      </SectionRow>
      <SectionRow dense>
        <Toggle
          labelText='Fast animations'
          checked={options.fastAnimations}
          onChange={() => options.setFastAnimations((on) => !on)}
        />
      </SectionRow>
    </>
  );
}

export default Settings;
