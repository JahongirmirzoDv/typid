"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { SPECIAL_KEY_BY_CODE, fingerLabel, instructionFor, instructionForCode, keyName, locate } from "@/content/keyboard";
import { keyOn, keysOf } from "@/content/keys";
import { getLayout } from "@/content/layouts";
import type { KeyDef, Layout } from "@/content/types";
import type { KeyKnowledge } from "@/engine/mastery";
import { useHydrated } from "@/lib/useHydrated";
import { localDay } from "@/store/db";
import { useSettings } from "@/store/settings";
import { ButtonLink, Segmented } from "@/ui";
import { useKnowledge } from "./knowledge";
import {
  LIGHTS,
  LIGHT_INFO,
  TOTAL_CHARACTERS,
  charDetails,
  charName,
  charsOfKey,
  extraCharOf,
  groupByLight,
  headline,
  keyView,
  mapSummary,
  missingWords,
  needsAttention,
  taughtKeys,
  viewOfChar,
  type AttentionItem,
  type CharDetails,
  type KeyView,
  type LightState,
  type MapView,
} from "./mastery-view";
import { isApple } from "./steps/shared";
import { useCourse } from "./useCourse";
import { ISO_EXTRA_KEY, KeyboardVisual, type KeyTone } from "./visuals";

const VIEWS: readonly { value: MapView; label: string; title: string }[] = [
  { value: "lower", label: "Lower case", title: "Letters, digits and marks typed without Shift" },
  { value: "upper", label: "Upper case", title: "Capitals and the marks typed with Shift" },
  { value: "all", label: "All", title: "Both characters of every key" },
];

/**
 * A panel inside the map. It is outlined, not filled, so it reads the same on
 * the page and on a card: the map is embedded in both.
 */
const PANEL = "rounded-theme border border-line p-4";

/** Where each light sits on a key, for the legend. */
const POSITION = ["top", "middle", "bottom"] as const;

/** One light. On, partly on and off differ by how full it is, not by colour alone. */
function Dot({ state, className = "" }: { state: LightState; className?: string }) {
  const look = state === "on" ? "border-main bg-main" : state === "part" ? "border-main bg-main/30" : "border-sub/70";
  return <span aria-hidden className={`block shrink-0 rounded-full border-[length:max(0.14em,1px)] ${look} ${className}`} />;
}

/** The three lights of a key, stacked in its corner: Place, Finger, Fluency. Sized in the key's own units. */
function Lights({ lights }: { lights: KeyView["lights"] }) {
  return (
    <span aria-hidden className="flex flex-col gap-[0.3em]">
      {LIGHTS.map((light) => (
        <Dot key={light} state={lights[light]} className="size-[0.72em]" />
      ))}
    </span>
  );
}

function Chip({ children }: { children: string }) {
  return (
    <kbd className="inline-grid h-9 min-w-9 place-items-center rounded-theme border border-b-2 border-line bg-surface-2 px-2 font-mono text-base text-text">
      {children}
    </kbd>
  );
}

/** Everything about one character of the selected key. */
function CharCard({ d }: { d: CharDetails }) {
  const status = d.learned ? "Learned" : d.taught ? "Learning" : "Not taught yet";
  return (
    <div className={`flex flex-col gap-3 ${PANEL}`}>
      <div className="flex flex-wrap items-center gap-3">
        <Chip>{d.key}</Chip>
        <p className="font-medium text-text">
          {d.name}
          {d.finger && <span className="font-normal text-sub"> · {d.finger}</span>}
        </p>
        <p className={`ml-auto text-sm ${d.learned ? "text-success" : "text-sub"}`}>{status}</p>
      </div>
      {d.instruction && <p className="text-sm text-text">{d.instruction}</p>}
      <ul className="flex flex-col gap-1.5 text-sm text-sub">
        {d.lights.map((l) => (
          <li key={l.light} className="flex items-start gap-2">
            <Dot state={l.lit ? "on" : "off"} className="mt-1 size-2.5" />
            <span>{l.words}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-sub">{d.review}</p>
      {d.unit && (
        <p className="text-sm text-sub">
          It is taught in{" "}
          <Link href={`/learn/${d.unit.id}/`} className="text-main underline underline-offset-4 hover:opacity-90">
            {d.unit.title}
          </Link>
          .
        </p>
      )}
    </div>
  );
}

/** A key that prints nothing: what it is called, which finger presses it and what it is for. */
function SpecialCard({ layout, code }: { layout: Layout; code: string }) {
  const key = keyOn(layout, code);
  const special = SPECIAL_KEY_BY_CODE.get(code);
  const name = keyName(layout, code) || code;
  return (
    <div className={`flex flex-col gap-3 ${PANEL}`}>
      <div className="flex flex-wrap items-center gap-3">
        <Chip>{name}</Chip>
        {key && <p className="text-sm text-sub">{fingerLabel(key.finger)}</p>}
      </div>
      <p className="text-sm text-text">{instructionForCode(layout, code)}</p>
      {special && <p className="text-sm text-sub">{special.does}</p>}
      <p className="text-sm text-sub">It prints no character, so it has no lights. The map counts the 94 characters.</p>
    </div>
  );
}

/** A character that a UK keyboard has and the course does not teach. */
function ExtraCard({ layout, char }: { layout: Layout; char: string }) {
  return (
    <div className={`flex max-w-2xl flex-col gap-3 ${PANEL}`}>
      <div className="flex flex-wrap items-center gap-3">
        <Chip>{char}</Chip>
      </div>
      <p className="text-sm text-text">{instructionFor(layout, char)}</p>
      <p className="text-sm text-sub">It is not one of the {TOTAL_CHARACTERS} characters of the course, so it has no lights.</p>
    </div>
  );
}

/** The keys still missing a light, grouped by light, each group with the exercise that lights it. */
function NeedsAttention({
  items,
  taughtCount,
  onSelect,
}: {
  items: readonly AttentionItem[];
  taughtCount: number;
  onSelect(ch: string): void;
}) {
  const id = useId();
  const groups = groupByLight(items);
  const missingOf = new Map(items.map((item) => [item.key, item.missing]));
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h3 id={id} className="text-lg font-semibold tracking-tight text-text">
        Needs attention
      </h3>
      {groups.length === 0 ? (
        <p className="text-sub">
          {taughtCount === 0
            ? "Nothing here yet. Keys show up once the course has taught them."
            : "Nothing here. Every key in this view that you have been taught is learned."}
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-4">
            {groups.map((group) => (
              <li key={group.light} className={`flex flex-col gap-3 sm:flex-row sm:items-start ${PANEL}`}>
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <p className="flex items-center gap-2 text-text">
                    <Dot state="off" className="size-3" />
                    <span className="font-medium">{LIGHT_INFO[group.light].label}</span>
                    <span className="text-sm text-sub">
                      missing on <span className="font-mono tabular-nums">{group.keys.length}</span>{" "}
                      {group.keys.length === 1 ? "key" : "keys"}
                    </span>
                  </p>
                  <ul className="flex flex-wrap gap-1.5">
                    {group.keys.map((ch) => (
                      <li key={ch}>
                        <button
                          type="button"
                          onClick={() => onSelect(ch)}
                          aria-label={`${charName(ch)}. Still to light: ${missingWords(missingOf.get(ch) ?? [])}. Show it on the map.`}
                          className="inline-grid h-8 min-w-8 place-items-center rounded-theme bg-surface-2 px-2 font-mono text-sm text-text hover:text-main"
                        >
                          {ch}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
                <ButtonLink href={group.href} size="sm" className="shrink-0 self-start border border-line">
                  {group.exercise}
                  <ArrowRight aria-hidden className="size-4" />
                </ButtonLink>
              </li>
            ))}
          </ul>
          <p className="text-sm text-sub">
            Every key also comes back in{" "}
            <Link href="/today/" className="text-main underline underline-offset-4 hover:opacity-90">
              today&apos;s session
            </Link>
            , which checks all three lights.
          </p>
        </>
      )}
    </section>
  );
}

/**
 * The mastery map: the keyboard with three lights in every key (Place, Finger,
 * Fluency), the count of characters learned, and what still needs attention.
 * Selecting a key shows everything about it. `compact` draws just the picture
 * and the counts, for embedding in another page. Another `version` reads what
 * is stored again, in place: the chosen key and the view stay.
 */
export function MasteryMap({ compact = false, version }: { compact?: boolean; version?: number }) {
  const hydrated = useHydrated();
  const layoutId = useSettings((s) => s.layout);
  const shape = useSettings((s) => s.shape);
  const legendSetting = useSettings((s) => s.legends);
  const sixFinger = useSettings((s) => s.sixFinger);
  const course = useCourse();
  const { list, ready } = useKnowledge(layoutId, version);

  const [view, setView] = useState<MapView>("lower");
  const [selected, setSelected] = useState<string | null>(null);
  // Read once: the map does not need to tick.
  const [clock] = useState(() => {
    const now = Date.now();
    return { now, today: localDay(now), dayOf: localDay };
  });

  const layout = getLayout(layoutId);
  const legends = legendSetting === "auto" ? (hydrated && isApple() ? "mac" : "pc") : legendSetting;
  const live = hydrated && course.ready && ready;

  const known = useMemo(() => {
    const map: Record<string, KeyKnowledge> = {};
    if (live) for (const k of list) map[k.key] = k;
    return map;
  }, [live, list]);
  const taughtList = useMemo(() => (live ? taughtKeys(course.knownKeys, list) : []), [live, course.knownKeys, list]);
  const taught = useMemo(() => new Set(taughtList), [taughtList]);
  const summary = useMemo(() => mapSummary(live ? list : []), [live, list]);

  const views = useMemo(() => {
    const map = new Map<string, KeyView>();
    for (const key of keysOf(layout)) map.set(key.code, keyView(charsOfKey(layout, key, view), known, taught));
    return map;
  }, [layout, view, known, taught]);

  const tones = useMemo(() => {
    const out: Record<string, KeyTone> = {};
    for (const [code, v] of views) {
      if (!v.taught) out[code] = "none";
      else if (v.learned) out[code] = "ok";
    }
    // An extra ISO key that is no key of the layout carries the same characters as the backslash key.
    if (out.Backslash && !views.has(ISO_EXTRA_KEY.code)) out[ISO_EXTRA_KEY.code] = out.Backslash;
    return out;
  }, [views]);

  const renderKey = (key: KeyDef) => {
    const v = views.get(key.code);
    return v && v.taught ? <Lights lights={v.lights} /> : null;
  };

  const selectedCode = selected === ISO_EXTRA_KEY.code && !views.has(selected) ? "Backslash" : selected;
  const selectedKey = selectedCode ? keyOn(layout, selectedCode) : undefined;
  const selectedChars = selectedKey ? charsOfKey(layout, selectedKey, view) : [];
  const extraChar = selectedKey ? extraCharOf(layout, selectedKey, view) : null;

  const attention = useMemo(
    () =>
      needsAttention(
        taughtList.filter((ch) => view === "all" || viewOfChar(layout, ch) === view),
        known,
      ),
    [taughtList, view, layout, known],
  );

  const selectChar = (ch: string) => {
    const loc = locate(layout, ch);
    if (!loc) return;
    const own = viewOfChar(layout, ch);
    if (view !== "all" && own && own !== view) setView(own);
    setSelected(loc.key.code);
  };

  const title = headline(summary);
  const keyboard = (
    <KeyboardVisual
      layout={layout}
      shape={shape}
      legends={legends}
      shifted={view === "upper"}
      tones={tones}
      marked={selected && !compact ? [selected] : undefined}
      renderKey={renderKey}
      onKeyClick={compact ? undefined : setSelected}
      size={compact ? "md" : "lg"}
      label={`Mastery map. ${title}.${compact ? "" : " Choose a key to see its lights."}`}
      className="mx-auto"
    />
  );

  return (
    <section aria-label="Mastery map" className={`flex flex-col ${compact ? "gap-5" : "gap-8"}`}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="flex flex-col gap-2">
          <p className="text-lg text-text">
            <span className={`mr-2 font-mono tabular-nums text-main ${compact ? "text-3xl" : "text-5xl"}`}>
              {summary.learned}
            </span>
            of <span className="font-mono tabular-nums">{summary.total}</span> characters learned
          </p>
          <dl className="m-0 flex flex-wrap gap-x-6 gap-y-1 text-sm text-sub">
            {LIGHTS.map((light) => (
              <div key={light} className="flex items-center gap-2">
                <Dot state="on" className="size-2.5" />
                <dt>{LIGHT_INFO[light].label}</dt>
                <dd className="m-0 font-mono tabular-nums text-text">{summary[light]}</dd>
              </div>
            ))}
          </dl>
        </div>
        <Segmented label="Characters shown on the map" value={view} options={VIEWS} onChange={(next) => setView(next)} size={compact ? "sm" : "md"} />
      </div>

      {/*
        The picture sits in a well of the page colour, so taught keys stand out from faint ones
        even when the map is on a card. On a narrow screen the full map keeps a readable size and
        scrolls sideways; its keys are buttons, so the keyboard can reach every part of it.
      */}
      <div className={`rounded-theme bg-bg p-3 sm:p-4 ${compact ? "" : "overflow-x-auto"}`}>
        <div className={compact ? "" : "min-w-[36rem]"}>{keyboard}</div>
      </div>

      {compact ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-sub">
          <p>Three lights a key, top to bottom: Place, Finger, Fluency. Faint keys are not taught yet.</p>
          <Link href="/stats/" className="inline-flex items-center gap-1 text-main hover:opacity-90">
            Open the full map
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            <ul className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
              {LIGHTS.map((light, i) => (
                <li key={light} className="flex items-start gap-2">
                  <Dot state="on" className="mt-1 size-2.5" />
                  <p className="text-sub">
                    <span className="font-medium text-text">{LIGHT_INFO[light].label}</span> ({POSITION[i]} light).{" "}
                    {LIGHT_INFO[light].legend}
                  </p>
                </li>
              ))}
            </ul>
            <p className="text-sm text-sub">
              A key is learned when all three are lit: it is tinted on the map. A faint key has not been taught yet.
            </p>
          </div>

          <div aria-live="polite" className="min-h-24">
            {!selectedKey || !selectedCode ? (
              <p className="text-sub">Choose a key on the map to see its finger, how to reach it, and what each light needs.</p>
            ) : selectedChars.length === 0 && extraChar ? (
              <ExtraCard layout={layout} char={extraChar} />
            ) : selectedChars.length === 0 ? (
              <SpecialCard layout={layout} code={selectedCode} />
            ) : (
              <div className={`grid gap-4 ${selectedChars.length > 1 ? "md:grid-cols-2" : "max-w-2xl"}`}>
                {selectedChars.map((ch) => (
                  <CharCard
                    key={ch}
                    d={charDetails(layout, ch, known[ch], { ...clock, taught: taught.has(ch), sixFinger })}
                  />
                ))}
              </div>
            )}
          </div>

          <NeedsAttention items={attention} taughtCount={taughtList.length} onSelect={selectChar} />
        </>
      )}
    </section>
  );
}
