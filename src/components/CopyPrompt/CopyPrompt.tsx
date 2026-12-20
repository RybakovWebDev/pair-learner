"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "react-feather";

import ActionButton from "../ActionButton";

import { ASSISTANT_PROMPT } from "@/data/assistantPrompt";
import { useI18n } from "@/i18n/I18n";

/** Puts the prompt for an AI assistant on the clipboard (Import a list, and the page about it). */
function CopyPrompt() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(copiedTimer.current), []);

  const copyPrompt = async () => {
    const prompt = t(ASSISTANT_PROMPT);
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      // Older browsers and pages without permission: the old way, through a field that is selected and copied.
      const field = document.createElement("textarea");
      field.value = prompt;
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      document.execCommand("copy");
      field.remove();
    }
    setCopied(true);
    // A second tap starts the two seconds again.
    clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <ActionButton icon={copied ? <Check size={20} /> : <Copy size={20} />} onClick={() => void copyPrompt()}>
      {copied ? t("Copied") : t("Copy prompt")}
    </ActionButton>
  );
}

export default CopyPrompt;
