"use client";
import { useRef } from "react";
import { Search, X } from "react-feather";

import styles from "./EditWords.module.css";
import { useI18n } from "@/i18n/I18n";

interface SearchFieldProps {
  id?: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

function SearchField({ id, placeholder, value, onChange, disabled }: SearchFieldProps) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={styles.search} data-off={disabled || undefined}>
      <Search size={20} aria-hidden='true' />
      <input
        id={id}
        ref={inputRef}
        type='search'
        aria-label={placeholder}
        placeholder={placeholder}
        maxLength={25}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      />
      {value && (
        <button
          type='button'
          aria-label={t("Clear search")}
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
        >
          <X size={20} />
        </button>
      )}
    </div>
  );
}

export default SearchField;
