"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { playKey } from "@/features/typing/sound";
import { useHydrated } from "@/lib/useHydrated";
import { getSettings, useSettings } from "@/store/settings";
import { Button, EmptyState, PageHeader } from "@/ui";
import { DataRows, ResetRow } from "./DataRows";
import { ErrorSoundPreview, FontPicker, SoundPicker, TextSample } from "./pickers";
import { ChoiceRow, RangeRow, Row, RowFilter, Section, ToggleRow, rowLabelId, sectionAnchor } from "./rows";
import { SECTIONS, rowApplies, rowsIn, visibleRows } from "./schema";
import { ThemeEditor } from "./ThemeEditor";
import { ThemePicker } from "./ThemePicker";

const rem = (v: number) => `${v.toFixed(2)} rem`;
const percent = (v: number) => `${Math.round(v * 100)}%`;
const wpm = (v: number) => `${v} wpm`;
const minutes = (v: number) => `${v} min`;

/** Lets the new volume be heard: the chosen key sound, or a click when key sounds are off. */
function playSample() {
  const { sound, volume } = getSettings();
  playKey({ sound: sound === "off" ? "click" : sound, volume, errorSound: false }, false);
}

/**
 * The settings page. Every change is saved the moment it is made; there is no
 * Save button. The search box hides the rows whose name does not match.
 */
export function SettingsPage() {
  const hydrated = useHydrated();
  const [query, setQuery] = useState("");
  const searching = query.trim() !== "";
  const layout = useSettings((s) => s.layout);
  const visible = useMemo(
    () => (searching ? new Set([...visibleRows(query)].filter((id) => rowApplies(id, { layout }))) : null),
    [query, searching, layout],
  );
  const found = visible?.size ?? 0;
  const sections = SECTIONS.filter((s) => visible === null || rowsIn(s.id).some((r) => visible.has(r.id)));

  return (
    <div className="pb-16">
      <PageHeader title="Settings" lead="Changes are saved as you make them.">
        <div className="relative w-full sm:w-72">
          <Search aria-hidden size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && query !== "") {
                e.preventDefault();
                setQuery("");
              }
            }}
            placeholder="Search settings"
            aria-label="Search settings"
            autoComplete="off"
            spellCheck={false}
            className="w-full rounded-theme bg-surface py-2 pl-9 pr-3 text-sm text-text placeholder:text-sub"
          />
        </div>
      </PageHeader>

      <p role="status" className="sr-only">
        {searching ? (found === 1 ? "1 setting found" : `${found} settings found`) : ""}
      </p>

      <nav aria-label="Sections of this page" className="-mx-1 mb-10 flex flex-wrap gap-x-1 gap-y-1 text-sm">
        {sections.map((s) => (
          <a key={s.id} href={`#${sectionAnchor(s.id)}`} className="rounded-md px-2 py-1 text-sub transition-colors hover:text-text">
            {s.title}
          </a>
        ))}
      </nav>

      {!hydrated ? (
        // Saved settings are read after the page loads; until then there is nothing true to show.
        <div aria-busy="true" className="min-h-[60vh]" />
      ) : searching && found === 0 ? (
        <EmptyState title={`No setting matches “${query.trim()}”`}>
          <p>Try one short word, like theme, sound or backup.</p>
          <Button className="mt-4" onClick={() => setQuery("")}>
            Show every setting
          </Button>
        </EmptyState>
      ) : (
        <RowFilter visible={visible}>
          <div className="space-y-14">
            <Section id="appearance">
              <Row id="theme" stacked>
                <ThemePicker labelledBy={rowLabelId("theme")} />
              </Row>
              <Row id="customTheme" stacked>
                <ThemeEditor />
              </Row>
              <Row id="font" stacked>
                <FontPicker labelledBy={rowLabelId("font")} />
              </Row>
              <RangeRow id="fontSize" format={rem} below={<TextSample />} />
              <ChoiceRow id="caret" />
              <ChoiceRow id="smoothCaret" />
              <ChoiceRow id="motion" />
            </Section>

            <Section id="sound">
              <Row id="sound" stacked>
                <SoundPicker labelledBy={rowLabelId("sound")} />
              </Row>
              <RangeRow id="volume" format={percent} onRelease={playSample} />
              <ToggleRow id="errorSound" below={<ErrorSoundPreview />} />
              <ToggleRow id="voice" />
            </Section>

            <Section id="behaviour">
              <ChoiceRow id="onError" />
              <ChoiceRow id="backspace" />
              <ChoiceRow id="difficulty" />
              <ToggleRow id="blind" />
              <ChoiceRow id="lessonOnError" />
            </Section>

            <Section id="display">
              <ToggleRow id="liveWpm" />
              <ToggleRow id="liveAccuracy" />
              <ToggleRow id="focusMode" />
              <ChoiceRow id="testKeyboard" />
              <ToggleRow id="showHands" />
            </Section>

            <Section id="keyboard">
              <ChoiceRow id="layout" />
              {rowApplies("emulateLayout", { layout }) && <ToggleRow id="emulateLayout" />}
              {rowApplies("shape", { layout }) && <ChoiceRow id="shape" />}
              <ChoiceRow id="legends" />
              <ChoiceRow id="sixFinger" />
            </Section>

            <Section id="goals">
              <RangeRow id="targetWpm" format={wpm} />
              <RangeRow id="dailyGoalMinutes" format={minutes} />
            </Section>

            <Section id="practice">
              <ToggleRow id="showAllPractice" />
            </Section>

            <Section id="data">
              <DataRows />
            </Section>

            <Section id="reset">
              <ResetRow />
            </Section>
          </div>
        </RowFilter>
      )}
    </div>
  );
}
