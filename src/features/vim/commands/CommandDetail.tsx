"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { lightsOf } from "@/content/vim/skills";
import type { VimLight, VimSkill } from "@/content/vim/types";
import { unitOfSkill } from "@/content/vim/units";
import { parseKeys } from "@/engine/vim/keys";
import type { VimKey } from "@/engine/vim/types";
import type { VimKnowledge } from "@/engine/vimSkill";
import { VimFreeBox, VimKeys } from "../box";
import { KeyHelp } from "../box/KeyHelp";
import { Elsewhere } from "../Elsewhere";
import { Ticked } from "../Ticked";
import { canTry, follow, keysFor, textFor } from "./tryIt";

const LIGHTS: Readonly<Record<VimLight, readonly [name: string, says: string]>> = {
  know: ["Know", "you can say what it does"],
  do: ["Do", "you get there with it"],
  choose: ["Choose", "you take it without being asked"],
};

/** An opened command: a text to try it on, its fingers, its lights, and the unit that teaches it. */
export function CommandDetail({ skill, note, autoFocus }: { skill: VimSkill; note: VimKnowledge | undefined; autoFocus: boolean }) {
  const unit = unitOfSkill(skill.id);
  return (
    <div className="flex flex-col gap-6 pb-8 pt-2 sm:px-3">
      {canTry(skill) ? (
        <TryCommand skill={skill} autoFocus={autoFocus} />
      ) : (
        <div className="flex max-w-2xl flex-col gap-3 text-sub">
          <p>This one is for your own editor. The practice box here does not do it.</p>
          <p>
            <VimKeys keys={skill.sample} size="sm" />
          </p>
        </div>
      )}
      <Elsewhere skill={skill.id} className="max-w-3xl text-sm" />
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-line pt-4">
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {lightsOf(skill).map((light) => {
            const lit = note?.[light].lit === true;
            const [name, says] = LIGHTS[light];
            return (
              <li key={light} className="flex items-center gap-2 text-sub">
                <span aria-hidden className={`size-2.5 rounded-full ${lit ? "bg-main" : "border border-line bg-surface-2"}`} />
                <span>
                  <span className={lit ? "font-medium text-text" : "font-medium"}>{name}</span>: {says}
                  <span className="sr-only">{lit ? " (on)" : " (not yet)"}</span>
                </span>
              </li>
            );
          })}
        </ul>
        {unit && (
          <Link href={`/vim/${unit.id}/`} prefetch={false} className="inline-flex items-center gap-1.5 text-sm font-medium text-main underline-offset-4 hover:underline">
            Learn it in unit {unit.number}: {unit.title}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        )}
      </div>
    </div>
  );
}

function TryCommand({ skill, autoFocus }: { skill: VimSkill; autoFocus: boolean }) {
  const keys = useMemo(() => parseKeys(keysFor(skill)), [skill]);
  const [place, setPlace] = useState<{ at: number; key: VimKey | null }>({ at: 0, key: null });
  const done = place.at >= keys.length;
  /** A browser closes the page with the last key, so the learner is never told to press it here. */
  const shown = skill.browserKey ? keys.length - 1 : keys.length;
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2 lg:gap-10">
      <div className="flex flex-col gap-2">
        <VimFreeBox
          start={textFor(skill)}
          autoFocus={autoFocus}
          onKey={(key, _pressed, before) => setPlace((p) => ({ at: follow(keys, p.at, key, before.mode === "insert" || before.mode === "replace"), key }))}
          onRestart={() => setPlace({ at: 0, key: null })}
        />
        <p aria-live="polite" className="min-h-6 text-success">
          {done && "That is it. Start again, or try it in another place."}
        </p>
      </div>
      <div className="lg:pt-2">
        {skill.browserKey && place.at === shown ? (
          <p className="text-lg leading-relaxed text-text">
            <Ticked text={`Now \`${skill.keys.split(" ")[0]}\`. But a browser may close the page with it. So here, press \`Ctrl-Backspace\`, or \`Option-Backspace\` on a Mac. It does the same.`} />
          </p>
        ) : (
          <KeyHelp keys={keys.slice(0, shown)} from="normal" place={{ at: place.at, aside: null, key: place.key }} shown={Infinity} />
        )}
      </div>
    </div>
  );
}
