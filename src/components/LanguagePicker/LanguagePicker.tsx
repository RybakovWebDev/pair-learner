import { ChevronDown } from "react-feather";

import styles from "./LanguagePicker.module.css";

import type { StarterWords } from "@/site/starterWords";

interface LanguagePickerProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  languages: StarterWords["languages"];
  /** The page's own language, which isn't offered. */
  known: string;
  /** An option of its own after the languages. */
  other?: { value: string; name: string };
}

/** A row with a menu of the languages to learn. */
function LanguagePicker({ label, value, onChange, languages, known, other }: LanguagePickerProps) {
  return (
    <label className={styles.picker}>
      <span>{label}</span>
      <span className={styles.select}>
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {languages
            .filter((language) => language.code !== known)
            .map((language) => (
              <option key={language.code} value={language.code}>
                {language.name}
              </option>
            ))}
          {other && <option value={other.value}>{other.name}</option>}
        </select>
        <ChevronDown size={18} aria-hidden='true' />
      </span>
    </label>
  );
}

export default LanguagePicker;
