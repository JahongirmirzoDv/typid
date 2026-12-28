"use client";

/*
 * The review page at /dev/vim/: the practice box with one task of each kind, and
 * the pictures that go with it. A task can be linked to: /dev/vim/?task=ring&hint=guided
 */

import { useState, type ReactNode } from "react";
import type { DemoBeat, VimHint, VimTask } from "@/content/vim/types";
import { useHydrated } from "@/lib/useHydrated";
import { Button, PageHeader, Segmented } from "@/ui";
import type { VimTry } from "../types";
import { VimBox, VimFreeBox, VimKeys, VimPlayer, VimStill } from "./index";

const LONG = Array.from({ length: 40 }, (_, i) => `Day ${i + 1}: water the ${["roses", "herbs", "beans", "lilies"][i % 4]}.`);

const TASKS: Readonly<Record<string, VimTask>> = {
  ring: {
    say: "Go to the word sun.",
    start: "▮The rain has stopped and\nthe sun is out again.\nLet us go for a walk.",
    goal: "The rain has stopped and\nthe ▮sun is out again.\nLet us go for a walk.",
    best: "jw",
    skills: ["down", "word"],
    why: "j goes down one line, and w to the next word.",
  },
  word: {
    say: "The picnic is on Friday. Change the day.",
    start: "Picnic plan\nWe meet on ▮Sunday at ten.\nBring some juice.",
    goal: "Picnic plan\nWe meet on Friday at ten.\nBring some juice.",
    best: "ciwFriday<Esc>",
    skills: ["change-word"],
    why: "ciw takes the whole word, wherever the cursor stands in it.",
  },
  lines: {
    say: "Take out the two lines about snow.",
    start: "Monday: sun\n▮Tuesday: snow\nWednesday: snow\nThursday: rain\nFriday: sun",
    goal: "Monday: sun\nThursday: rain\nFriday: sun",
    best: "2dd",
    also: ["dj"],
    skills: ["delete-line", "count"],
    why: "dd takes one line, and a 2 before it takes two.",
  },
  select: {
    say: "Select the word garden.",
    start: "The ▮garden gate is open.",
    goal: "The ▯garde▮n gate is open.",
    mode: "visual",
    best: "viw",
    skills: ["visual"],
  },
  code: {
    say: "Change the text inside the quotes to bye.",
    start: "function greet(name) {\n  const word = \"▮hello\";\n  return word + name;\n}",
    goal: "function greet(name) {\n  const word = \"bye\";\n  return word + name;\n}",
    best: "ci\"bye<Esc>",
    skills: ["inside-quotes"],
  },
  save: {
    say: "Add the missing dot, and save the text.",
    start: "▮The shop opens at nine",
    goal: "The shop opens at nine.",
    saved: true,
    best: "A.<Esc>:w<CR>",
    skills: ["save"],
  },
  leave: {
    say: "Your elbow hit the keys, and a word is gone. Leave Vim, and save nothing.",
    start: "This is only a ▮test.",
    before: "D",
    goal: "This is only a test.",
    quit: "unsaved",
    best: ":q!<CR>",
    skills: ["quit"],
  },
  replace: {
    say: "Every cat is a dog. Change them all.",
    start: "▮The cat sleeps.\nA cat runs.\nMy cat eats a fish.",
    goal: "The dog sleeps.\nA dog runs.\nMy dog eats a fish.",
    best: ":%s/cat/dog/<CR>",
    skills: ["replace-all"],
    why: "The % stands for every line.",
  },
  macro: {
    say: "Put a dash before every line.",
    start: "▮milk\nbread\napples",
    goal: "- milk\n- bread\n- apples",
    best: "qaI- <Esc>jq2@a",
    skills: ["record", "play"],
    why: "The recording ends on the next line, so it can be played again at once.",
    proof: { start: "▮tea\nrice\neggs", goal: "- tea\n- rice\n- eggs", say: "Here is another list." },
  },
  proof: {
    say: "Change the price to 8.",
    start: "The ▮hat costs 5 euros.",
    goal: "The hat costs 8 euros.",
    best: "f5r8",
    skills: ["find-char"],
    proof: { start: "The ▮red scarf costs 5 euros.", goal: "The red scarf costs 8 euros.", say: "The same shop has a scarf." },
  },
  long: {
    say: "Go to line 33.",
    start: `▮${LONG.join("\n")}`,
    goal: LONG.map((line, i) => (i === 32 ? `▮${line}` : line)).join("\n"),
    best: "33G",
    skills: ["go-to-line"],
  },
  far: {
    say: "On line 30, change the plant to roses.",
    start: LONG.map((line, i) => (i === 24 ? `▮${line}` : line)).join("\n"),
    goal: LONG.map((line, i) => (i === 29 ? "Day 30: water the roses." : line)).join("\n"),
    best: "5j$bciwroses<Esc>",
    skills: ["change-word"],
  },
  register: {
    say: "Copy the word code.",
    start: "The secret ▮code is 4711.",
    goal: "The secret code is 4711.",
    registers: { '"': "code" },
    best: "yiw",
    skills: ["yank"],
  },
};

const BEATS: readonly DemoBeat[] = [
  { keys: "w", say: "w goes to the next word." },
  { keys: "ciw", say: "ciw takes the word away. Now Vim waits for a new one, and every key types a letter." },
  { keys: "green", say: "The new word." },
  { keys: "<Esc>", say: "Esc goes back to Normal mode. The change is finished." },
  { keys: "jb.", say: "The dot does the same change once more, one line below." },
];

const HINTS: readonly VimHint[] = ["guided", "prompted", "unaided"];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-20">
      <h2 className="mb-6 text-xl font-semibold text-text">{title}</h2>
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  );
}

/** Which task the address asks for. */
function asked(): { id: string; hint: VimHint } {
  const query = new URLSearchParams(window.location.search);
  const id = query.get("task") ?? "";
  const hint = query.get("hint") as VimHint;
  return { id: id in TASKS ? id : "ring", hint: HINTS.includes(hint) ? hint : "prompted" };
}

export function BoxGallery() {
  return useHydrated() ? <Gallery /> : null;
}

function Gallery() {
  const [{ id, hint }, choose] = useState(asked);
  const [tries, setTries] = useState<VimTry[]>([]);
  const last = tries.at(-1);
  const ids = Object.keys(TASKS);
  return (
    <>
      <PageHeader title="Vim practice box" lead="Every kind of task, and the pictures that go with them." />
      <div className="mb-10 flex flex-col items-start gap-4">
        <div className="flex flex-wrap gap-2">
          {ids.map((name) => (
            <Button key={name} size="sm" variant={name === id ? "primary" : "secondary"} onClick={() => choose({ id: name, hint })}>
              {name}
            </Button>
          ))}
        </div>
        <Segmented label="Help" size="sm" value={hint} options={HINTS.map((value) => ({ value, label: value }))} onChange={(value) => choose({ id, hint: value })} />
      </div>

      <VimBox
        task={TASKS[id]}
        hint={hint}
        autoFocus
        onTry={(t) => setTries((all) => [...all, t])}
        advice={last && last.task === TASKS[id] && last.reached && last.keys.length > 8 ? { kind: "shorter", say: "There is a shorter way.", keys: TASKS[id].best } : null}
        onNext={() => choose({ id: ids[(ids.indexOf(id) + 1) % ids.length], hint })}
      />
      <pre data-tries className="mt-10 overflow-x-auto rounded-theme bg-surface p-4 text-sm text-sub">
        {last ? JSON.stringify({ ...last, task: undefined, events: last.events.length, keys: last.keys.join("") }) : "No try yet."}
      </pre>

      <Section title="VimPlayer">
        <VimPlayer start={"The ▮red door\nThe red gate"} beats={BEATS} />
      </Section>

      <Section title="VimStill">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <VimStill label="With a cursor" text={"one ▮two\nthree"} />
          <VimStill label="What differs is marked" text={"one six\nthree\nfour"} against={"one two\nthree\nfive"} />
          <VimStill label="A selection" text={"one ▯two thre▮e\nfour"} mode="visual" size="sm" />
          <VimStill label="Whole lines" text={"one\n▯two\nthr▮ee\nfour"} mode="visual-line" size="sm" />
          <VimStill label="A box" text={"o▯ne\ntwo\nth▮ree"} mode="visual-block" size="sm" />
          <VimStill label="Insert mode" text={"one ▮two"} mode="insert" size="sm" />
        </div>
      </Section>

      <Section title="VimKeys">
        <VimKeys keys={"ciwFriday<Esc>"} />
        <VimKeys keys={"ciwFriday<Esc>"} next={5} />
        <VimKeys keys={":%s/cat/dog/g<CR>"} />
        <VimKeys keys={"<C-r><C-d>f A, and more<Esc>"} />
        <VimKeys keys={"ci\"bye<Esc>"} size="sm" />
      </Section>

      <Section title="VimFreeBox">
        <VimFreeBox start={"Try ▮anything here.\nNothing can break."} />
      </Section>
    </>
  );
}
