@AGENTS.md

# Typid

A free touch-typing school: a static Next.js site, English only, no accounts. At runtime it calls
only its own `/api/sync`, and only for learners who turned syncing on. It teaches where every key is and which finger presses it, then gives practice for all of it.

`docs/PLAN.md` says what the site teaches and why. Read the section for the feature you are building
before you write code.

## Conventions the code does not show

**Static export.** `next build` writes plain files to `out/`. Every route prerenders; dynamic
routes export `generateStaticParams()`; `params` is a Promise. For any Next API new to this repo,
read its page under `node_modules/next/dist/docs/app/` first: Next 16 differs from older versions.

**Browser state.** `localStorage`, IndexedDB and `window` are read in effects and event handlers.
Prerendered HTML shows the signed-out, no-progress state; components that depend on stored data
render after `useHydrated()` (`src/lib/useHydrated.ts`) returns true.

**The engine is pure.** `src/engine/` and the logic in `src/content/` take time and randomness as
arguments (`t` parameters, an `Rng` from `src/engine/rng.ts`) and touch no DOM, clock, or
`Math.random()`. This is what makes lessons repeatable and stats testable.

**Test first.** For `src/engine/` and logic in `src/content/`, write the Vitest test, run it and
see it fail, then implement. Hand-compute expected numbers in a comment beside the assertion.

**Keystroke hot path.** Typing goes through `TypingArea` (`src/features/typing/`), which updates
the DOM directly. React state changes at most a few times per second while someone is typing.

**Single sources of truth — import them:**
- keys, fingers, reach instructions: `src/content/keys.ts`, `src/content/keyboard.ts`
- score formulas: `src/engine/stats.ts`
- settings: `src/store/settings.ts`; course progress: `src/store/progress.ts`
- stored history and per-key knowledge: `src/store/db.ts`

**Stored notes change in one step.** When a new value depends on the old one, use `updateValue` from
`src/store/db.ts`: between `getValue` and `setValue`, a round of syncing may have written.

**Everything stored has a merge rule.** A new table, field of `Progress` or key-value note needs its
rule in `src/features/sync/merge.ts` and its shape in `src/store/rows.ts`, with a test for two
devices that both changed it. The design is at the top of `src/features/sync/round.ts`.

**Colour comes from theme tokens.** Use the Tailwind colour names defined in
`src/app/globals.css` (`bg-bg`, `bg-surface`, `text-text`, `text-sub`, `text-main`, `text-error`…).
Twelve themes swap those variables, so a literal colour breaks eleven of them.

**Content is original or credited.** Text, word lists and snippets are written here or come from
`data-src/` with an entry in `src/content/credits.ts`. Monkeytype (GPL), Keybr (AGPL) and other
typing sites are off limits as sources of code, word lists, quotes or theme files.

**Privacy.** The site's code makes no requests to other sites and ships no analytics or third-party
scripts. What syncing sends is encrypted in the browser first. `PrivacyPage.tsx` says exactly what is
sent and kept: change it with the code.

**Voice of the interface.** Plain, short, encouraging sentences a twelve-year-old can follow.
Say what to do ("Rest your left index finger on F"), not what the software is doing.

## Before you finish

Run `npm test` and `npm run typecheck` and report their result lines. For a change to a page or to
syncing, run `npm run e2e` too.

**When a lead agent gave you a brief**, others are editing this tree at the same time: change only the
files the brief names, report what you need from other files, and leave git to the lead.
