"use client";

import { ArrowRight } from "lucide-react";
import { useMemo, useState } from "react";
import { keyName } from "@/content/keyboard";
import { accuracyScore, keyWpm } from "@/engine/adaptive";
import { KeyboardVisual, toneLook, type KeyTone } from "@/features/learn/visuals";
import { Kbd, Segmented } from "@/ui";
import { keyLabel, percent, plural } from "./format";
import { MIN_KEY_ATTEMPTS, anyMissed, heatTones, leastAccurateKeys, slowestKeys, statsByCode, type HeatMode, type KeyRank } from "./keymap";
import { LINKS } from "./links";
import { CardLink, ControlFrame, Empty, Section } from "./Section";
import type { StatsData } from "./useStatsData";

const MODES: readonly { value: HeatMode; label: string; title: string }[] = [
  { value: "speed", label: "Speed", title: "How fast each key is against your target speed" },
  { value: "errors", label: "Mistakes", title: "How often each key is pressed wrong" },
];

const TONES: readonly KeyTone[] = ["good", "ok", "weak", "none"];

const TONE_WORDS: Readonly<Record<HeatMode, Readonly<Record<KeyTone, string>>>> = {
  speed: { good: "at your target", ok: "getting there", weak: "slow", none: "not timed enough yet" },
  errors: { good: "accurate", ok: "a few mistakes", weak: "many mistakes", none: "not typed enough yet" },
};

/** A small square drawn the way the map draws a key of that tone: fill and outline both differ, not colour alone. */
function ToneSwatch({ tone }: { tone: KeyTone }) {
  const look = toneLook(tone);
  const edge = look.edge ? `border ${look.edge.dashed ? "border-dashed" : "border-solid"} ${look.edge.border}` : "";
  return <span aria-hidden className={`inline-block h-3.5 w-3.5 shrink-0 rounded-[3px] ${look.bg} ${edge}`} />;
}

function codeOf(target: EventTarget): string | null {
  return target instanceof Element ? (target.closest<HTMLElement>("[data-code]")?.dataset.code ?? null) : null;
}

function RankList({ title, keys, value, empty }: { title: string; keys: readonly KeyRank[]; value(k: KeyRank): string; empty: string }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium text-text">{title}</h3>
      {keys.length === 0 ? (
        <p className="text-sm text-sub">{empty}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {keys.map((k) => (
            <li key={k.key} className="flex items-center justify-between gap-4 text-sm">
              <Kbd>{keyLabel(k.key)}</Kbd>
              <span className="font-mono tabular-nums text-text">{value(k)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** The keyboard coloured by how well each key goes, with the weakest keys listed beside it. */
export function HeatmapSection({ data }: { data: StatsData }) {
  const { layout, keyStats, targetWpm, shape, legends } = data;
  const [mode, setMode] = useState<HeatMode>("speed");
  const [pointed, setPointed] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);

  const byCode = useMemo(() => statsByCode(layout, keyStats), [layout, keyStats]);
  const tones = useMemo(() => heatTones(layout, keyStats, mode, targetWpm), [layout, keyStats, mode, targetWpm]);
  const slow = useMemo(() => slowestKeys(keyStats), [keyStats]);
  const sloppy = useMemo(() => leastAccurateKeys(keyStats), [keyStats]);
  const empty = Object.keys(keyStats).length === 0;

  const code = pointed ?? focused ?? pinned;
  const stat = code ? byCode[code] : undefined;
  const tone = code ? tones[code] : undefined;

  let readout: string;
  if (!code) readout = "Point at a key, or move to the keyboard and use the arrow keys, to see its numbers.";
  else if (tone === undefined && !stat) readout = `${keyName(layout, code)}: this key is not timed.`;
  else if (!stat) readout = `${keyName(layout, code)}: not typed yet.`;
  else {
    const wpm = keyWpm(stat);
    const parts = [
      wpm === null ? "no speed yet" : `${Math.round(wpm)} wpm`,
      `${percent(accuracyScore(stat) * 100)} accuracy`,
      plural(stat.n, "press", "presses"),
    ];
    if (stat.n < MIN_KEY_ATTEMPTS) parts.push("too few to grade");
    readout = `${keyName(layout, code)}: ${parts.join(" · ")}`;
  }

  return (
    <Section
      id="heatmap"
      title="Keyboard heatmap"
      lead={
        mode === "speed"
          ? `Each key against your target of ${targetWpm} wpm. Mistakes pull a key down too.`
          : "How often each key is pressed wrong."
      }
      actions={
        !empty && (
          <ControlFrame>
            <Segmented label="What the colours show" value={mode} options={MODES} onChange={(m) => setMode(m)} />
          </ControlFrame>
        )
      }
    >
      {empty ? (
        <Empty title="No keys timed yet">Type a test or a lesson and every key you press is timed and coloured here.</Empty>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_15rem]">
          <div className="min-w-0">
            {/* On a narrow screen the picture keeps a readable size and scrolls sideways. */}
            <div className="relative -mx-1 overflow-x-auto px-1 py-1">
              <div
                className="min-w-[30rem]"
                onPointerOver={(e) => setPointed(codeOf(e.target))}
                onPointerLeave={() => setPointed(null)}
                onFocus={(e) => setFocused(codeOf(e.target))}
                onBlur={() => setFocused(null)}
              >
                <KeyboardVisual
                  layout={layout}
                  tones={tones}
                  marked={pinned ? [pinned] : undefined}
                  shape={shape}
                  legends={legends}
                  size="lg"
                  onKeyClick={(c) => setPinned((p) => (p === c ? null : c))}
                  label={`Keyboard heatmap of ${mode === "speed" ? "speed" : "mistakes"}. Choose a key to see its numbers.`}
                  className="mx-auto"
                />
              </div>
            </div>

            <p aria-live="polite" className="mt-3 min-h-10 text-center text-sm text-sub">
              <span className={code ? "font-mono text-text" : undefined}>{readout}</span>
            </p>

            <ul aria-label="What the colours mean" className="m-0 mt-1 flex list-none flex-wrap justify-center gap-x-5 gap-y-1.5 p-0 text-xs text-sub">
              {TONES.map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <ToneSwatch tone={t} />
                  {TONE_WORDS[mode][t]}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-6 sm:flex-row sm:gap-10 lg:flex-col lg:gap-6">
            <RankList
              title="Slowest keys"
              keys={slow}
              value={(k) => (k.wpm === null ? "–" : `${Math.round(k.wpm)} wpm`)}
              empty="Keys appear here after five presses each."
            />
            <RankList
              title="Least accurate keys"
              keys={sloppy}
              value={(k) => percent(k.accuracy)}
              empty={anyMissed(keyStats) ? "Keys appear here after five presses each." : "No mistakes on any key yet. Well done."}
            />
            {(slow.length > 0 || sloppy.length > 0) && (
              <div className="sm:self-end lg:self-start">
                <CardLink href={LINKS.trainer}>
                  Practise these
                  <ArrowRight aria-hidden size={16} />
                </CardLink>
              </div>
            )}
          </div>
        </div>
      )}
    </Section>
  );
}
