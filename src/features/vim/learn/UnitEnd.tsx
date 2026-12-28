"use client";

import { ArrowRight, Award, Eye, RotateCcw } from "lucide-react";
import { vimSkill } from "@/content/vim/skills";
import { VIM_STARS, type VimUnitMeta } from "@/content/vim/types";
import { VIM_STAGES } from "@/content/vim/units";
import { startTask } from "@/engine/vim/task";
import { useFocusSoon } from "@/features/learn/steps/shared";
import type { Stars } from "@/features/learn/scoring";
import { Button, ButtonLink, Kbd } from "@/ui";
import { VimKeys } from "../box";
import { SkillKeys } from "../SkillKeys";
import { Ticked } from "../Ticked";
import { canDo } from "./canDo";
import { StarRow } from "./parts";
import { ownSkills, type CheckItem } from "./steps";

export interface UnitEndProps {
  unit: VimUnitMeta;
  stars: Stars;
  passed: boolean;
  right: number;
  total: number;
  xp: number;
  missed: readonly CheckItem[];
  /** The unit to go on to; null when everything is learned. */
  next: VimUnitMeta | null;
  /** Do these once with the keys shown. */
  onShow(items: readonly CheckItem[]): void;
  /** Take another check at once. */
  onCheck(): void;
  /** Do the unit again from its first step. */
  onAgain(): void;
}

/** How many have to be right for so many percent. */
const needed = (percent: number, total: number) => Math.ceil((percent * total) / 100);

function starWords(stars: Stars, total: number): string | null {
  if (stars === 0 || stars === 3) return null;
  if (stars === 2) return `All ${total} right give you the third star.`;
  // In a short check 85 percent is all of them already.
  return needed(VIM_STARS.two, total) === total ? `All ${total} right give you three stars.` : `${needed(VIM_STARS.two, total)} right give you two stars, all ${total} give you three.`;
}

/** The end of a unit: stars, what the learner can do now, the commands, what was missed, and one way on. */
export function UnitEnd({ unit, stars, passed, right, total, xp, missed, next, onShow, onCheck, onAgain }: UnitEndProps) {
  const link = useFocusSoon<HTMLAnchorElement>();
  const button = useFocusSoon<HTMLButtonElement>();
  const exam = unit.kind === "exam";
  const checkpoint = unit.kind === "checkpoint";
  const skills = ownSkills(unit).flatMap((id) => vimSkill(id) ?? []);
  const title = passed ? (exam ? "You passed the exam" : checkpoint ? `${VIM_STAGES.find((s) => s.id === unit.stage)!.title}: done` : "Unit learned") : "Not yet";
  const hint = starWords(stars, total);

  return (
    <section aria-labelledby="unit-end" className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center gap-9 py-4">
      <div className="flex flex-col items-center gap-5 text-center">
        <StarRow stars={stars} size="lg" />
        <div role="status" className="flex flex-col gap-3">
          <h2 id="unit-end" className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
            {title}
          </h2>
          <p className="max-w-xl text-lg text-balance text-text">
            {passed ? canDo(unit) : `You had ${right} of ${total}. With ${needed(VIM_STARS.one, total)} right you go on. Do the ones you missed with the keys shown, then try a new check.`}
          </p>
          <p className="text-sub">
            {passed && `${right} of ${total} right. `}
            {hint}
            {xp > 0 && ` +${xp} XP`}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {!passed && missed.length > 0 && (
            <Button ref={button} variant="primary" size="lg" onClick={() => onShow(missed)}>
              Show me the ones I missed
              <Kbd>Enter</Kbd>
            </Button>
          )}
          {passed && exam && (
            <ButtonLink ref={link} href="/vim/certificate/" variant="primary" size="lg">
              <Award aria-hidden className="size-5" />
              Print your certificate
            </ButtonLink>
          )}
          {passed && !exam && next && (
            <ButtonLink ref={link} href={`/vim/${next.id}/`} variant="primary" size="lg">
              Next: {next.title}
              <ArrowRight aria-hidden className="size-4" />
            </ButtonLink>
          )}
          {passed && !exam && !next && (
            <ButtonLink ref={link} href="/vim/" variant="primary" size="lg">
              Back to the Vim course
            </ButtonLink>
          )}
        </div>
      </div>

      {passed && skills.length > 0 && (
        <div className="w-full">
          <h3 className="mb-3 text-sm text-sub">{checkpoint ? "The commands of this stage" : skills.length === 1 ? "Your new command" : "Your new commands"}</h3>
          {checkpoint ? (
            <ul className="grid grid-cols-1 gap-x-8 gap-y-2.5 sm:grid-cols-2">
              {skills.map((s) => (
                <li key={s.id} className="flex items-baseline gap-3">
                  <span className="w-36 shrink-0 sm:w-40">
                    <SkillKeys keys={s.keys} />
                  </span>
                  <span className="text-text">{s.name}</span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="flex flex-col gap-2">
              {skills.map((s) => (
                <li key={s.id} className="flex flex-col gap-x-5 gap-y-2 rounded-theme bg-surface px-5 py-4 sm:flex-row sm:items-center">
                  <span className="shrink-0 text-xl sm:w-48">
                    <SkillKeys keys={s.keys} />
                  </span>
                  <span className="flex flex-col">
                    <span className="font-medium text-text">{s.name}</span>
                    <span className="text-sub">{s.does}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {missed.length > 0 && (
        <div className="w-full">
          <h3 className="mb-3 text-sm text-sub">{missed.length === 1 ? "The one you missed" : `The ${missed.length} you missed`}</h3>
          <ul className="flex flex-col gap-2">
            {missed.map((item, i) => (
              <li key={i} className="flex flex-col items-start gap-3 rounded-theme bg-surface px-5 py-4">
                <Missed item={item} />
                {item.kind === "task" && passed && (
                  <Button variant="ghost" size="sm" className="-ml-2" onClick={() => onShow([item])}>
                    <Eye aria-hidden className="size-4" />
                    Do it once with the keys shown
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2">
        {!passed && (
          <Button variant="ghost" onClick={onCheck}>
            Go straight to a new check
          </Button>
        )}
        <Button variant="ghost" onClick={onAgain}>
          <RotateCcw aria-hidden className="size-4" />
          Do the unit again
        </Button>
        <ButtonLink href="/vim/" variant="ghost">
          Back to the Vim course
        </ButtonLink>
      </div>
    </section>
  );
}

/** Some answers are sentences already. */
const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

function Missed({ item }: { item: CheckItem }) {
  if (item.kind === "task") {
    return (
      <>
        <p className="text-text">{item.task.say}</p>
        <VimKeys keys={item.task.best} size="sm" from={startTask(item.task).mode} />
        {item.task.why && (
          <p className="text-sm text-sub">
            <Ticked text={item.task.why} />
          </p>
        )}
      </>
    );
  }
  const { ask, choices, answer, why, text } = item.question;
  return (
    <>
      <p className="text-text">
        <Ticked text={ask} />
      </p>
      <p className="text-sm text-sub">
        {text === undefined && (
          <span className="text-text">
            <Ticked text={sentence(choices[answer])} />{" "}
          </span>
        )}
        <Ticked text={why} />
      </p>
    </>
  );
}
