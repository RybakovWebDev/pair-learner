"use client";
import { GitMerge, Trash2 } from "react-feather";

import ChoiceDialog from "../ChoiceDialog";

import { useLibrary } from "@/contexts/LibraryContext";
import { useI18n } from "@/i18n/I18n";

/** Asked on signing in while this browser has words of its own, on whatever page that happens (the app's
 * `SignInChoiceView`). Nothing is asked when the browser has none, and an empty account simply takes them. */
function LibraryChoice() {
  const { t } = useI18n();
  const { question, answer } = useLibrary();
  const browser = question?.browserPairs ?? 0;
  const account = question?.accountPairs ?? 0;
  const pairs = (count: number) => t("{count} word pairs", { count });
  // Tags too, when either side has any.
  const hasTags = !!question && question.browserTags + question.accountTags > 0;
  const library = (pairCount: number, tagCount: number) =>
    hasTags ? `${pairs(pairCount)}, ${t("{count} tags", { count: tagCount })}` : pairs(pairCount);

  return (
    <ChoiceDialog
      isOpen={!!question}
      title={account === 0 ? t("Keep the words in this browser?") : t("You have words in two places")}
      counts={[
        { label: t("In this browser"), value: library(browser, question?.browserTags ?? 0) },
        { label: t("In your account"), value: library(account, question?.accountTags ?? 0) },
      ]}
      choices={[
        {
          key: "combine",
          icon: <GitMerge size={20} />,
          title: t("Combine them"),
          detail: t("Adds this browser's words to your account. Exact duplicate pairs are skipped."),
        },
        {
          key: "account",
          icon: <Trash2 size={20} />,
          isDestructive: true,
          title: t("Use my account's words"),
          detail: t("The {pairs} in this browser will be deleted.", { pairs: pairs(browser) }),
          confirm: {
            title: t("Delete {pairs} from this browser?", { pairs: pairs(browser) }),
            message: t("They are not in your account, so this cannot be undone."),
            confirmText: t("Delete"),
          },
        },
      ]}
      cancel={{ title: t("Cancel") }}
      busy={question?.busy}
      error={question?.error ? t("Your words could not be combined. Please try again.") : null}
      onChoose={(key) => void answer(key as "combine" | "account")}
      onCancel={() => void answer("stay-out")}
    />
  );
}

export default LibraryChoice;
