"use client";
import styles from "./Settings.module.css";

import { Section, SectionCard, SectionRow } from "../Section";
import SegmentSwitch from "../SegmentSwitch";
import Toggle from "../Toggle";

import type { Theme } from "@/constants";
import { useTheme } from "@/contexts/ThemeContext";
import { useGameOptions } from "@/hooks/useGameOptions";
import { useHydrated } from "@/hooks/useHydrated";

const THEME_OPTIONS: { value: Theme; title: string }[] = [
  { value: "dark", title: "Dark" },
  { value: "light", title: "Light" },
  { value: "auto", title: "Automatic" },
];

/** How the site looks and how the game behaves. Everything here is kept in this browser only. */
function Settings() {
  const { theme, setTheme } = useTheme();
  const hydrated = useHydrated();

  return (
    <div className={styles.wrapper}>
      <h1>Settings</h1>

      <Section title='Theme'>
        <SegmentSwitch label='Theme' options={THEME_OPTIONS} value={theme} onChange={setTheme} />
        <p className={styles.note}>Automatic follows your device.</p>
      </Section>

      <Section title='Game'>
        <SectionCard>{hydrated ? <GameOptions /> : <div className={styles.placeholder} />}</SectionCard>
      </Section>
    </div>
  );
}

function GameOptions() {
  const options = useGameOptions();

  return (
    <>
      <SectionRow>
        <Toggle
          labelText='Endless mode'
          note='Solved pairs are replaced while you play'
          checked={options.endlessMode}
          onChange={() => options.setEndlessMode((on) => !on)}
        />
      </SectionRow>
      <SectionRow>
        <Toggle
          labelText='Mix columns'
          note='Either word of a pair can be on either side'
          checked={options.mixColumns}
          onChange={() => options.setMixColumns((on) => !on)}
        />
      </SectionRow>
      <SectionRow>
        <Toggle
          labelText='Show mistake count'
          checked={options.showMistakes}
          onChange={() => options.setShowMistakes((on) => !on)}
        />
      </SectionRow>
      <SectionRow>
        <Toggle
          labelText='Show sparkles'
          checked={options.showSparkles}
          onChange={() => options.setShowSparkles((on) => !on)}
        />
      </SectionRow>
      <SectionRow>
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
