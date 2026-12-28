# Typid — a free touch-typing school with a Monkeytype-style feel

## Context

The project folder started empty. The goal is a completely free website that takes a
person from "never touch-typed" to fast, in one place. It must **teach** — where every key is,
which finger presses it, and how to remember the whole keyboard — and then give practice for all
of it, on a clean, minimal Monkeytype-style typing surface. The bar is "not simple, very useful".

Decided with you: **English only**; **no accounts** (progress lives in the browser, with backup
export/import, built so cloud sync can be added later); **teaching key placement and finger
positions, and remembering them, is the core of the site**.

My calls: the name **Typid** (from the folder), the stack, an original colour theme in the
Monkeytype spirit, no ads and no tracking, and a QWERTY course (Dvorak, Colemak, Colemak-DH and
Workman work in tests and the trainer).

## What the research changed

Eleven agents studied Monkeytype, Keybr, TypingClub, Typing.com, Ratatype and others, learner
complaints, teaching methods, the research literature and licensing.

- **Practice alone does not make people remember the keyboard.** In one study, typists averaging
  72 WPM could place only about 15 of 26 letters on a blank keyboard. Remembering where keys are
  has to be taught and tested on purpose. **No free site does this** (no blank-keyboard
  exercises, no finger quizzes), so it is Typid's main difference.
- **Learners hop between three sites** (a lesson site, then Keybr, then Monkeytype). Typid does
  all three jobs.
- **Top complaints elsewhere**: Monkeytype has no lessons or finger guidance; Keybr uses nonsense
  words and traps people on one key; nobody teaches Shift, numbers and symbols well; ads and
  paywalls (Typing.com locks 172 of 224 adult lessons).
- **Short, spaced sessions win**: learners needed 35 hours at 1 hour a day versus 50 hours at
  4 hours a day. Typid is built around a 10–15 minute daily session and timed reviews.
- **Licensing**: Monkeytype (GPL), Keybr (AGPL) and the google-10000-english list cannot be
  copied. All code is written fresh; content is openly licensed or self-written (see Content).
- **Safari may delete browser storage after 7 days of use without a visit**, so the site reminds
  people to back up or turn on sync, first on their third day of practice, and asks the browser to
  keep the data.

## How Typid teaches (the core of the site)

**1. Stage 0, "Know your keyboard"** — before any typing, untimed and unscored: a tour of the
rows; the home position and the bumps on F and J; the eight fingers and the colour zone each one
owns; Space, Enter and Backspace; posture and keeping eyes on the screen. Passed when the learner
places all eight home keys and their fingers correctly on a blank keyboard, twice.

**2. A fixed teaching script for every key** (about 5 minutes, roughly 60 presses of the new key):

| Step | What happens |
|---|---|
| 1 Warm-up | 60 s recall of keys already learned, no hints |
| 2 Meet the key | key lights up, its finger is coloured on the hand, one line of instruction: "E — left middle finger, up from D, then back to D" (optionally read aloud) |
| 3 Guided presses | press it 5 times, unscored |
| 4 Reach and return | `ded ded` ×10, so the finger learns the path from and back to its home key |
| 5 Hints off | ×10 with the keyboard hint hidden; it returns only after a mistake |
| 6 Tell apart | ×20 mixed with its neighbours and the other keys of the same finger |
| 7 Mixed keys | 30 single-key prompts, 40% the new key, the rest every key learned so far |
| 8 Real words | two lines of real words and phrases using only learned keys |
| 9 Key check | on a **blank keyboard**: click where the key is, pick its finger on the hand diagram, type it unhinted |

**3. Memory exercises** (their own "Recall" section, usable any time):
- *Find the key* — a letter appears, press it with the on-screen keyboard hidden.
- *Place the letter* — click where a letter lives on a blank keyboard.
- *What key is this?* — a blank key lights up, type its letter.
- *Which finger?* — pick the finger for a key on a hand diagram.
- *Finger sweep* — a finger is named, type every key it owns.
- *Neighbours* — "what is above D?", "what is left of K?".
- *Fill the keyboard* — place all 26 letters from memory in 80 seconds.
- *Letter dictation* — keys are spoken, type them with the keyboard hidden.

**4. Mastery map** — every key gets three lights: **Place** (found on a blank keyboard in under
3 s, three sessions running), **Finger** (finger quiz right twice, a day apart), **Fluency**
(95% of the last 30 unhinted presses, on two days). A key is learned only with all three, and the
map counts them ("41 of 94 characters learned"), so "knows the whole keyboard" is measurable.

**5. Timed reviews** — each key comes back for review after 1, 2, 4, 7, 14 and 30 days; a miss
sends it back to day 1. Forgotten keys return automatically.

**6. One "Continue" button** — the daily session: keys due for review → one new key → a weak-key
drill → real text → recap. About 10–15 minutes. A learner never has to choose what to do next.
The first days hold more units, so that letters come early. After a week away the day is shorter and
brings no new keys; when much was forgotten, new keys wait. Somebody who types already gets drills
chosen by their speed.

**7. Hints fade in four levels** per key: key and finger shown → finger only → blank keyboard →
keyboard hidden. A key moves up on unhinted accuracy and drops one level after two misses in a row.
Key checks and unit quizzes always run with hints off.

**8. Every key is taught, not just letters** — all 94 characters, both Shift keys, Space, Enter,
Backspace, Tab, Caps Lock, Delete, the arrows, Home/End, Esc and the function row (find and
press), editing shortcuts in a practice editor (copy, cut, paste, undo, select all, move and
delete by word; Ctrl or Cmd shown to match the device), and the number pad. An automated check
fails the build if any key lacks a teaching lesson, a finger, or a reach instruction.

**9. Honest about fingers** — a web page cannot see which finger pressed a key. Typid checks what
it can: which Shift key was used (must be the opposite hand), finger quizzes, and patterns that
suggest a drifted hand (typing V for B), plus a "feel for the bumps" reminder.

**One slip is one mistake** — when a letter is left out, the letters after it stand in the wrong
place without being mistakes. `src/engine/align.ts` lines the typing up with the text, so the missed
key gets the blame, and lessons and charts count one slip. The speed and accuracy of a test keep the
usual formulas, so they can be compared with other sites.

**10. Printable finger chart**, and a blank one to fill in by hand.

## The course: 12 stages, 81 units, about 500 short lessons

| Stage | Units |
|---|---|
| 0 Know your keyboard | keyboard tour · home position and bumps · fingers and colour zones · Space, Enter, Backspace · posture and eyes on screen |
| 1 Home row | `f j` · `d k` · `s l` · `a ;` · review · `g h` · checkpoint |
| 2 Top row | `e i` · `r u` · review · `t y` · `w o` · review · `q p` · checkpoint |
| 3 Bottom row | `n b` · `m v` · review · `c ,` · `x .` · `z /` · pangrams · alphabet checkpoint |
| 4 Capitals and punctuation | left Shift · right Shift · capitals in sentences · `? :` · `' "` · `- !` · review · paragraph checkpoint |
| 5 Editing keys | Backspace and Delete · Enter and Tab · Caps Lock · arrows, Home, End · select, copy, cut, paste, undo · move and delete by word · Esc and the function row |
| 6 Fluency | top 100 words · bigrams · trigrams and endings · top 500 words · one-hand and alternating words · double letters and tricky words · rhythm and reading ahead · 2-minute checkpoint |
| 7 Numbers | `4 7` · `5 6` · `3 8` · `2 9` · `1 0` · dates, prices, times · checkpoint |
| 8 Symbols | `@ # $` · `% ^ & *` · `( )` · `_ = +` · `[ ] { }` · `\ | \` ~` · `< >` · emails, URLs, maths · checkpoint |
| 9 Code | operators and naming styles · HTML and CSS · JavaScript · Python · checkpoint |
| 10 Number pad | `4 5 6 Enter` · `1 2 3 0 .` · `7 8 9 + - * /` · data-entry checkpoint |
| 11 Mastery | zero-mistake drills · speed bursts · top 1000 words · 5-minute endurance · final exam and certificate |

- New keys arrive two at a time, the same finger on each hand, and each uses the script above.
- The course is for QWERTY as on a US keyboard, and for QWERTY (UK): the same units, with the steps
  that differ on a UK keyboard (`"`, `@`, `#`, `\`, `|`, `~` and the shape around Enter and the left
  Shift). Progress is shared between the two.
- Stages 0–4 are the core path; numbers, symbols, code and number pad can be taken in any order.
- **Guided, never locked**: "Continue" always knows the next step and a placement test lets
  experienced typists skip ahead. A learner may open any unit, but it only counts as learned after
  its key check.
- Stars: 1 for passing the key check, 2 with 95% accuracy in the unit quiz, 3 with 98%. Speed
  goals start only at the Fluency stage.
- Until the alphabet checkpoint, the practice area shows just four things (Recall, weak keys,
  words from keys I know, test) and games use only learned keys, so beginners are not swamped.
  A switch shows everything.

## Everything else a visitor gets

**Test (home page)** — the Monkeytype experience: time 15/30/60/120 s, words 10/25/50/100, quotes
by length, zen, custom text; punctuation and numbers toggles; word tiers 200/1k/5k/10k; three-line
view, smooth caret, interface fades while typing; Tab+Enter restart. Result screen: WPM, accuracy,
raw, consistency, a per-second chart with error marks, slow and missed words, and one click to
practise them. Same formulas as Monkeytype, so numbers are comparable. New visitors see a
"Start learning" banner above the test; learners see "Continue".

**Practice hub — about 33 modes**
- *Speed*: word sprints, top 200/1k/5k/10k, 10-word bursts, race your personal-best ghost.
- *Accuracy*: zero-mistake, must-correct, slow-and-steady pace caret, blind.
- *Weak spots*: smart trainer, my missed words, my slowest letter pairs, pick-a-key, per-finger
  and per-row drills.
- *Building blocks*: bigrams, trigrams and endings, double letters, one-hand words, capitals,
  punctuation, numbers, symbols, number pad.
- *Real text*: quotes, books with a saved bookmark, your own text (paste or .txt), code (JS/TS,
  Python, HTML, CSS, SQL, Go, Rust, C), dictation, read-ahead, memory, daily challenge, your own words
  (a small task to write about; the text is neither saved nor sent).

**Smart trainer** — tracks speed and error rate for every key and letter pair and builds drills
from **real words** containing your weakest ones. Accuracy counts (95% gate), the focus key can be
skipped or chosen, target speed is adjustable, and each key shows why it is weak. It only uses
keys the course has covered, so it never fights the course order.

**Games (5)** — Word Rain, Alphabet Sprint, Climber, Balloon Pop, Bot Race; local high scores.

**Stats** — the mastery map, WPM and accuracy over time, personal bests, keyboard heatmap,
per-finger stats, slowest keys and pairs, most-missed words, activity calendar, history with CSV
export, and a plateau coach.

**Motivation** — daily goal in minutes (default 10), forgiving streak, XP and levels, about 40
badges, a self-issued certificate (labelled as not externally verified).

**Settings** — 12 original themes plus a theme editor, 7 fonts, caret styles, key-click sounds
generated in the browser, mistake and backspace rules, layout, ANSI/ISO shape, Mac/PC key labels,
which finger types `6`. A command palette (Esc or Ctrl/Cmd+Shift+P) reaches everything: pages,
lessons, practice modes, guides, Vim commands and settings.

**Guides** — 15 short original guides (how to practise, both Shift keys, plateaus, relearning and
the expected dip, how scores are calculated, learning Vim, and others).

**Vim course** — a second course under `/vim/`, for somebody who has never opened Vim: 14 stages, 91
units, 135 commands, and a page for somebody who is stuck in Vim. It has its own specification, [VIM.md](VIM.md). The typing course, its counts,
badges and certificates never count it.

**Private and offline** — no ads, no analytics, no cookies, no sign-up; installable; works offline.

Phones: tests, recall quizzes and games work with the on-screen keyboard; typing lessons, the course
page and the welcome screen show a card that says a real keyboard is needed, sends the link to a
computer and lists what works on the phone.

Shared computers: the page of an assignment asks whose progress it is. Somebody else saves it to a
file first and then starts clean.

## Architecture

**Stack** (versions confirmed from the npm registry today): Next.js 16.5 App Router with
`output: 'export'`, React 19.3, TypeScript, Tailwind CSS 4.3, Zustand 5, Dexie 4 (IndexedDB),
lucide-react, Vitest 5, Playwright 1.66. Next static export rather than a plain Vite app because
every lesson and guide gets its own pre-rendered, search-findable page while the output is still
plain files that host for free. Dynamic routes use `generateStaticParams()`.

**Layout**
```
src/app/         routes: / (test) · learn/ · learn/[lessonId]/ · recall/[exercise]/ · today/
                 practice/[mode]/ · trainer/ · games/[game]/ · stats/ · settings/ · guide/[slug]/
                 start/ · chart/ (printable) · certificate/ · about/ · privacy/ · credits/
src/engine/      pure TypeScript, no React: types.ts · session.ts · stats.ts · keystats.ts
                 adaptive.ts · review.ts (timed-review scheduler) · mastery.ts · rng.ts
                 generate/{words,drills,ngrams,numbers,symbols,text}.ts
src/content/     keys.ts (every key: code, characters, row, hand, finger, home key, reach text)
                 layouts/*.ts · words/en-{200,1k,5k,10k}.json · ngrams.ts · sentences.ts
                 quotes.json · code/*.ts · curriculum/{stages,units,teach,build}.ts
                 guides/*.ts · themes.ts · achievements.ts
src/features/    typing/{surface.ts,TypingArea.tsx,input.ts,caret.ts,useTypingSession.ts}
                 learn/{TeachCard,KeyboardVisual,Hands,HintLevel,MasteryMap,voice}.tsx
                 recall/ · today/ · editor-sim/ · test/ · practice/ · trainer/ · games/ · stats/
                 settings/ · palette/ · motivation/ · onboarding/
src/store/       settings.ts · progress.ts · db.ts · backup.ts
src/ui/          shared buttons, tabs, dialog, tooltip, toast
scripts/         build-wordlists.mjs · build-quotes.mjs      data-src/  raw sources + licences
public/books/    one lazily loaded JSON file per book
e2e/             Playwright specs
```

`src/content/keys.ts` is the single source of truth: the on-screen keyboard, the hands, every
teaching card, every recall exercise and the coverage check are all generated from it.

**Typing engine** (`src/engine/`)
- An append-only event log (`performance.now()` timestamps); every number is derived from it by
  pure functions, never from timer ticks.
- `session.ts`: one state machine for tests and lessons — on mistake
  `continue | stopLetter | stopWord`, backspace `free | currentWord | off`, end by time / word
  count / end of text.
- `stats.ts`: `wpm = correct-word chars / 5 / minutes`; `raw = all typed chars / 5 / minutes`;
  `accuracy = correct / (correct + incorrect)` keystrokes; `consistency = 100 × (1 − tanh(c + c³/3
  + c⁵/5))`, `c` = population st-dev ÷ mean of per-second speed (hidden for runs under 10 s).
- `adaptive.ts`: per key and letter pair `{n, emaMs, emaErr, lastSeen}`; mastered at `n ≥ 20`,
  speed at target, accuracy ≥ 0.95; word choice = best of 20 weighted samples.
- `review.ts` and `mastery.ts`: the 1/2/4/7/14/30-day schedule, the three lights per key and the
  four hint levels, as pure tested functions.

**Typing surface** (`src/features/typing/`)
- Text comes from a hidden `<textarea>` via `beforeinput`/`input` (works with phones and IMEs);
  `keydown` supplies only the physical key (`event.code`, which also tells left from right Shift),
  timing and shortcuts.
- `surface.ts` updates per-letter elements and the caret directly (caret moved with `transform`),
  so React does not re-render on each keystroke.
- Errors are shown by underline as well as colour; `prefers-reduced-motion` is respected.

**Practice editor** (`src/features/editor-sim/`) — a contained text box for the editing-keys
stage. Shortcuts the browser reserves (new tab, close tab) are shown but not trapped; Tab is
trapped only inside the exercise, with Esc to leave.

**Storage** (`src/store/`)
- localStorage (Zustand, versioned with `migrate`): settings, unit stars, XP, streak, badges.
- IndexedDB (Dexie): results, key and letter-pair stats, per-key knowledge (place, finger,
  fluency, review date, hint level), missed words, daily activity, saved texts, bookmarks, game
  scores. Records carry `id`, `updatedAt`, `schemaVersion` so sync can be added later.
- `backup.ts`: JSON export/import, `navigator.storage.persist()`, backup reminders, and graceful
  handling when storage is full.

**Look** — an original default theme in the Monkeytype spirit (charcoal background, one warm
accent, monospace text), about 10 CSS variables per theme, untyped text at WCAG AA contrast.

**Content and licences**

| Content | Source | Licence |
|---|---|---|
| Word tiers 200/1k/5k/10k | top-10k list from Google Books Ngrams 2010–2019 (`orgtre/google-books-ngram-frequency`), filtered by `scripts/build-wordlists.mjs` | CC BY 3.0, credited |
| Quotes and books | about 12 public-domain books by authors dead 80+ years, from Standard Ebooks / Project Gutenberg, headers stripped | CC0 / public domain |
| Teaching text, sentences, drills, guides, code snippets | written by me | original |
| Keys, layouts, finger map, hand and keyboard drawings | made by hand | original |
| Fonts | Roboto Mono (default), JetBrains Mono, Fira Code, IBM Plex Mono, Source Code Pro, Atkinson Hyperlegible Mono, Lexend Deca | OFL 1.1 |
| Sounds and spoken instructions | Web Audio and the browser's built-in speech | none needed |

Fallback if the word list does not match its README: NGSL 1.2 (CC BY-SA 4.0) as a separate
credited file.

## Build order

1. **Foundation** — scaffold with `create-next-app`, static-export config, theme tokens, page
   shell and navigation, shared UI pieces, `git init`.
2. **Engine, test-first** — event log, session state machine, stats, generators, adaptive scoring,
   review scheduler and mastery rules; `keys.ts` and layouts; then the typing surface and stores.
3. **Content** — word tiers, letter pairs, sentence bank, quotes and books, code snippets, the 81
   unit definitions, the per-key teaching script builder and the lesson builder.
4. **Teaching features first** — keyboard and hands visuals, teaching cards, Stage 0, the recall
   exercises, mastery map, timed reviews and the daily session.
5. **Other features** (independent folders, built in parallel): test page and results · practice
   hub and smart trainer · practice editor · stats · games · settings, themes and command palette ·
   guides, onboarding and static pages · motivation.
6. **Integration and polish** — cross-links, onboarding flow, phone layout, accessibility pass,
   offline support, printable chart, sitemap and metadata.
7. **Review and verification** — independent reviewers hunt for bugs, fixes, then the checks below.

How I'll run it: steps 1–4 myself in order (everything depends on them, and teaching is the part
to get right); step 5 with parallel agents, each owning its own folder; step 7 with separate
reviewer agents that try to break what was built.

## What approving this plan authorises

- Installing the npm packages named above into this folder.
- Downloading one word-frequency CSV from GitHub and about 12 public-domain book texts from
  Standard Ebooks / Project Gutenberg into `data-src/`.
- `git init` and local commits at each milestone (no remote, nothing pushed).

Not included: putting the site online. That needs your own hosting account; I'll leave a ready
`out/` folder and the upload steps (Cloudflare Pages is the free option with no bandwidth cap).

## Out of scope for this version

Accounts, online multiplayer, global leaderboards, other languages, a course for non-QWERTY layouts,
ads and analytics. (Optional sync without an account came later: see `src/features/sync/round.ts`.)

## Verification

- `npm test` — Vitest:
  - stats formulas against hand-computed cases (60 correct characters in 12 s = 60 WPM);
  - session rules (backspace, stop-on-letter, extra and missed characters);
  - review schedule, the three mastery lights and hint-level changes;
  - **coverage**: every key in `keys.ts` has a finger, a reach instruction and a teaching lesson;
    all 94 characters and every listed special key appear in the course; no lesson uses a key
    not yet taught.
- `npm run build` — static export succeeds and `out/` has a page for every lesson and guide.
- `npx playwright test`:
  - Stage 0 can be completed; a key lesson runs all nine steps and its key check (blank-keyboard
    click, finger pick, unhinted typing) lights the key on the mastery map;
  - with the clock moved forward two days, that key appears as due in the daily session;
  - using the wrong Shift key in a Shift lesson is flagged;
  - a 15 s test ends on a result with a chart; export → reset → import restores everything;
    theme switch, command palette and each game work.
- Manual pass in the built-in browser at desktop and phone widths: the first-lesson flow as a
  complete beginner, hint fading, recall exercises, the practice editor, focus mode, reduced
  motion, light and high-contrast themes, and a clean console.
- Credits page lists every source in the table above.
