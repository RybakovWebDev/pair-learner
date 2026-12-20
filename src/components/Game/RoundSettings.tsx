"use client";
import type { CSSProperties } from "react";

import styles from "./Game.module.css";

import { SectionCard, SectionRow } from "../Section";
import SegmentSwitch from "../SegmentSwitch";
import TickMenu from "../TickMenu";
import Toggle from "../Toggle";

import { INFINITE_ROUND, type LearnAction, type LearnState, tagSummary } from "@/game/learnScreen";
import { useI18n } from "@/i18n/I18n";

interface RoundSettingsProps {
  state: LearnState;
  dispatch: (action: LearnAction) => void;
  rowCount: number;
  rowOptions: number[];
  onRowCountChange: (rows: number) => void;
  onMatchAllTagsChange: (on: boolean) => void;
  /** Too few pairs to play: only the tags can change that. */
  isShort: boolean;
  /** The tags are still loading, and there are some: their row keeps its place. */
  expectsTags: boolean;
  isChoosingTags: boolean;
  onChoosingTagsChange: (isOpen: boolean) => void;
}

/** What the next round is made of, on one card. */
function RoundSettings({
  state,
  dispatch,
  rowCount,
  rowOptions,
  onRowCountChange,
  onMatchAllTagsChange,
  isShort,
  expectsTags,
  isChoosingTags,
  onChoosingTagsChange,
}: RoundSettingsProps) {
  const { t } = useI18n();
  const { tags, untickedTags, matchAllTags, roundLength } = state;
  // With every tag ticked the whole library plays, whatever is chosen here. Then it shows off, as "Faster refills" does
  // without endless mode, and the choice comes back with the next tag that's unticked.
  const canMatchAll = untickedTags.length > 0;

  return (
    <SectionCard>
      {(tags.length > 0 || expectsTags) && (
        <SectionRow>
          <TickMenu
            label={t("Tags to play with")}
            trigger={
              <>
                <span>{t("Tags")}</span>
                <span className={styles.value}>{tagSummary(tags, untickedTags, matchAllTags)}</span>
              </>
            }
            items={tags.map((tag) => ({ id: tag.id, name: tag.name, isOn: !untickedTags.includes(tag.id) }))}
            isOpen={isChoosingTags}
            disabled={expectsTags}
            onOpenChange={onChoosingTagsChange}
            onToggle={(id) => dispatch({ type: "toggleTag", id })}
            all={{ name: t("All tags"), onToggle: (ticked) => dispatch({ type: "allTags", ticked }) }}
            footer={
              <div className={styles.matchAll} data-off={!canMatchAll || undefined}>
                <Toggle
                  labelText={t("Only pairs with all selected tags")}
                  checked={canMatchAll && matchAllTags}
                  disabled={!canMatchAll}
                  onChange={() => onMatchAllTagsChange(!matchAllTags)}
                />
              </div>
            }
          />
        </SectionRow>
      )}

      <SectionRow>
        <div className={styles.setting} data-off={isShort || undefined}>
          <p>{t("Number of rows")}</p>
          <SegmentSwitch
            label={t("Number of rows")}
            options={rowOptions.map((rows) => ({ value: rows, title: String(rows) }))}
            value={rowCount}
            onChange={onRowCountChange}
            disabled={isShort}
            look='cells'
            onCard
          />
        </div>
      </SectionRow>

      <SectionRow>
        <div className={styles.setting} data-off={isShort || undefined}>
          <div className={styles.settingTitle}>
            <label htmlFor='length'>{t("Round length")}</label>
            <span className={styles.value}>
              {roundLength === INFINITE_ROUND ? t("Infinite") : t("{count} seconds", { count: roundLength })}
            </span>
          </div>
          <div className={styles.slider}>
            <span aria-hidden='true'>30</span>
            <input
              type='range'
              id='length'
              min='30'
              max={INFINITE_ROUND}
              step='30'
              value={roundLength}
              style={{ "--at": (roundLength - 30) / (INFINITE_ROUND - 30) } as CSSProperties}
              aria-valuetext={roundLength === INFINITE_ROUND ? t("Infinite") : t("{count} seconds", { count: roundLength })}
              onChange={(e) => dispatch({ type: "roundLength", seconds: Number(e.target.value) })}
              disabled={isShort}
            />
            <span aria-hidden='true' className={styles.infinity}>
              ∞
            </span>
          </div>
        </div>
      </SectionRow>
    </SectionCard>
  );
}

export default RoundSettings;
