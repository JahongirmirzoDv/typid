"use client";

import { getLayout } from "@/content/layouts";
import { ROW_ORDER } from "@/content/keys";
import type { Mode, VimKey } from "@/engine/vim/types";
import { KeyboardVisual } from "@/features/learn/visuals";
import { useHydrated } from "@/lib/useHydrated";
import { devicePlatform } from "@/features/editor-sim/dom";
import { resolveIsMac } from "@/features/editor-sim/keys";
import { useSettings } from "@/store/settings";
import type { Place } from "./guide";
import { fingerHint, isElsewhere } from "./hint";
import { useOtherPlaces } from "./otherPlaces";
import { VimKeys } from "./VimKeys";
import { asideWords } from "./words";

export interface KeyHelpProps {
  /** The whole answer. */
  keys: readonly VimKey[];
  /** The mode in which it begins. */
  from: Mode;
  place: Place & { key: VimKey | null };
  /** Up to which key it is shown. */
  shown: number;
}

/** The keys of the answer with the next one lit, and on a wide screen the keyboard with that key and its finger. */
export function KeyHelp({ keys, from, place, shown }: KeyHelpProps) {
  const layoutId = useSettings((s) => s.layout);
  const shape = useSettings((s) => s.shape);
  const six = useSettings((s) => s.sixFinger);
  const legends = useSettings((s) => s.legends);
  const hydrated = useHydrated();
  const elsewhere = useOtherPlaces();
  const layout = getLayout(layoutId);

  const { at, aside } = place;
  const visible = keys.slice(0, shown);
  const next: VimKey | null = aside ? (aside.back?.[0] ?? null) : (visible[at] ?? null);
  const hint = next === null || isElsewhere(next, elsewhere) ? null : fingerHint(layout, next, six);
  const line = aside ? asideWords(place.key, aside.n, aside.back) : (hint?.say ?? "");

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex min-h-10 flex-wrap items-center justify-center gap-2">
        <VimKeys keys={visible} from={from} next={at} />
        {shown < keys.length && (
          <span className="font-mono text-lg text-sub" aria-label="and more">
            …
          </span>
        )}
      </div>
      <p className={`min-h-12 max-w-2xl text-center text-base @xl:min-h-6 ${aside ? "text-main" : "text-sub"}`}>
        {at >= visible.length && !aside && shown < keys.length ? "Now the next one is yours to find, or ask for it." : line}
      </p>
      <div className="hidden w-full md:block">
        <KeyboardVisual
          layout={layout}
          shape={shape}
          legends={hydrated && resolveIsMac(legends, devicePlatform()) ? "mac" : "pc"}
          rows={ROW_ORDER}
          next={hint?.codes}
          className="mx-auto max-w-[36rem]!"
          label={hint ? `Keyboard. ${hint.say}` : "Keyboard"}
        />
      </div>
    </div>
  );
}
