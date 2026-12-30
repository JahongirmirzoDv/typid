# The Vim course

A second course beside the typing course, for somebody who has never opened Vim up to somebody who
does their daily work in it. It is free all the way, needs no account, and runs in the browser.

Sources of truth: commands `src/content/vim/skills.ts`, outline `src/content/vim/units.ts`, slow habits
`src/content/vim/habits.ts`, contracts `src/content/vim/types.ts`, `src/engine/vim/types.ts` and
`src/features/vim/types.ts`. This file says why, and holds the rules those files cannot show.

## Why people give up, and what we do about it

| They say | We do |
|---|---|
| Work got slower for weeks | A separate place to be slow in. The first page says so, and tells them to keep their old editor for work until "Vim in your own editor" (after stage 6). |
| I was stuck in a mode | "Never stuck" is the fifth unit, and getting out of trouble returns in reviews. The mode is always shown in words. |
| hjkl feels slower than a mouse | A real win in the fourth unit (`ciw`, then `.`). hjkl gets one unit; words and search follow at once, and every move is used to change something. |
| After three hours I still could not keep a list in Vim | `o`, `dd` and `p` are the sixth unit, "A line more, a line less", after undo (so that a wrong `dd` is no harm) and before saving (so that there is something worth a file). After the eight units of the first stage one can stop, and use Vim for notes and lists. The later units go on from there: `O` or `o`, `3dd` and `dG`, `yy` and `P`. |
| I know commands but not when to use them | Tasks say the goal, never the keys. Mixed rounds where the learner chooses. After a long way round: the shorter one. |
| I forget them | Every command has its own review days (1, 2, 4, 7, 14, 30). |
| Games did not help at work | Plain text first, then real code, then a list of review notes; from stage 6 on, each check ends with one thing to do at work this week. |

What we offer together and free: the whole way from zero to macros and `:g`, the learner's **own** slow step
named with a better way, that step brought back for review, and the finger and Shift key for every Vim key.
Other sites have reviews, par and daily tasks too, so the pages do not claim to be the first or the only one with them.
They say what a learner can do afterwards, not how many times faster they will be.

## Words

Plain English for a twelve-year-old and for people who learned English at school. No idioms. "Last" means the final one,
never the one before. Always "Normal mode". The first time: a *move* (Vim's help says motion), an *action* (operator),
a *thing* (text object), a *slot* (register).

## How a unit teaches

A `lesson` has 6 to 9 steps:

1. **read** — why this helps, in one screen: one idea, one small example.
2. **watch** — the box plays a real edit, with captions that say the meaning of each key ("d: delete", "i\": inside the quotes").
3. **fingers** — the command as one movement, with the keyboard and the hand shown. Left out when its keys are ones the
   learner types all the time.
4. **do, guided** — tasks with the keys shown and lit.
5. **do, prompted** — tasks that say only the goal. The keys on request, without penalty.
6. **ask** — 2 to 4 questions: what will this do, which is right here, what went wrong.
7. **do, unaided** — tasks where the new command has to be told apart from ones learned before. Whoever had every step before it right the first
   time may go straight to the check, and nothing counts as skipped.
8. **check** — 5 or 6 new tasks and 2 questions (7 or 8 in all), no help.

Tasks in 4, 5 and 7: 2, 3 and 3 in a unit that teaches one or two commands, else 3, 5 and 4. `vim-modes` and `vim-hjkl` have no
step 7. `vim-modes` begins with a guided task before the read card: type hello in Normal mode, see that no word appears and a line opens
(the o did that), press Esc, then `i` and hello.

`review`: read (short), then prompted and unaided tasks that mix what was learned, questions, check. `vim-real-text` and `vim-real-code`
have `job` steps. `checkpoint`: one read card (what is asked), then a check of 8 to 10 tasks and 2 to 4 questions over the stage; from stage
`search` on, the read card ends with one thing to do at work this week. `cards`: read, watch (when the box can), ask, a small job for the
learner's own editor as a read card; its check has questions only. Questions that only the cards of one unit can answer carry its id
(`about: "vim-at-work"`): the second check of that unit asks them, and practice, the second check of a stage and all others never do. `exam`: one read card and a check of 12 tasks.

**A task is good when**
- it reads like something a person would want: a name spelled wrong, a price that changed, a debug line to remove. Plain text in the
  first stages, code from stage `aim` on, both all along. No `foo bar baz`;
- `say` states the goal in plain words, with the exact new text when there is one. It never names a key;
- the goal needs `skills[0]`: without it the best answer is longer, by 2 keys or more where the command allows it (a, D, C, s, P, O save one).
  In the check of a lesson the shortest answer without the commands of that unit is over the check limit (below). A task for a count
  says the number when it is over 5 ("seven lines down"). One that does not say it stays at 5 or less, which one sees at a look, and there pressing the move
  again and again counts too. In the stage `visual` a task ends with the selection still on (`mode` and ▯), or changes a stretch that no single move or thing names;
- `best` is what a calm, experienced person would press, not a trick, with commands from this unit or before (`skillsUpTo`), and every
  command it needs from this unit is in `skills`;
- the cursor is part of the goal only for moves (▮ in `goal`), and never after `dd`, `gg`, `G`, `>>`, `Ctrl-d`, unless every line in reach starts in column 1:
  Vim and Neovim put it in different columns;
- the cursor starts inside the pair, or on one of its ends, for ( [ { < and tags. For quotes it never starts between two quoted texts;
- before `vim-words`, a task for the dot stands in a list with the words in the same column, and the new word is not longer than the old
  one (red to old), so that `j` lands inside the next word;
- in the stage `move`, from `vim-words` on, about half of the tasks end with a change the learner knows (x, a, ciw, dot): go to the wrong word and make it right;
- numbers for Ctrl-a have no minus sign or date in front;
- lines have at most 60 characters and texts at most 12 lines (`vim-scroll` and stages `travel` and `master`: up to 100);
- it does not depend on something that differs between Vim, Neovim, VS Code and JetBrains, unless the lesson is about that.

**Never asked for in a task:** Ctrl-W, Ctrl-N, Ctrl-T (browsers keep them), and commands marked `cards`. In `vim-while-typing` the box takes
Ctrl-Backspace (Option-Backspace on a Mac) as Ctrl-w.

**A unit that comes later** (`added: true` in `units.ts`; so far `vim-at-work`) must not make a finished course look unfinished. `unitsFor(completed)` leaves it out for
somebody who has finished a unit that stands behind it, until they learn it: it is not in "n of n units", "Continue" does not open it, and the hub names it in one line, "To read when you
like". Its commands are ones the course teaches already, so the exam, the lights and the certificate stay as they are. A step id is the place in the unit, and what is stored goes by it: steps of a
published unit keep their number and order, and only their texts change.

## Which Vim

Vim 9.1 with its own `defaults.vim`, plus autoindent, expandtab, shiftwidth=2, softtabstop=2, nojoinspaces, hlsearch. The box alone also has
scrolloff=0 and an empty formatoptions, and a window of 20 lines; it shows line numbers from 1 on every text of two lines or more.

What `vim-your-editor` gives to copy into `~/.vimrc` (a file of one's own switches Vim's defaults off, so it asks for them; checked on macOS):

    unlet! skip_defaults_vim
    source $VIMRUNTIME/defaults.vim
    set autoindent expandtab shiftwidth=2 softtabstop=2 nojoinspaces hlsearch number

For Neovim only the third line. The three stand as a block of `type: "copy"` with a button, and what explains them stands outside it. To prove them again: `vim ~/.vimrc` with
`HOME` set to an empty folder, `i`, paste, Esc, `:wq`; then `vim` starts without a message, and `:set ai? et? sw? sts? js? hls? nu?` says what the card promises.

The course says where Neovim, VS Code and JetBrains differ (`Y`, the dot after a selection, the cursor column after `dd`), and in `vim-screen` that H and L stop five lines from the edge in one's own Vim.
**A command that is missing or does something else in VS Code or JetBrains stands in `elsewhere.ts`**, once for all places: the lesson (a block `elsewhere`), `/vim/commands/`
and the printed sheet. The learner reads "as of" with the month; the comment on top has the day, the versions and the files that were read. To check again, read those files at the newest version
(VSCodeVim: `src/vimscript/exCommandParser.ts`, `src/cmd_line/commands/`, `src/configuration/configuration.ts`; IdeaVim: `engine_ex_commands.json`, `ReadMe.md`; Neovim: `runtime/doc/vim_diff.txt`), then change
the notes, the comment and `ELSEWHERE_AS_OF` together. Two cards say something with a date in their own words: "What is different there" (`vim-your-editor`) and "Keys that editors add" (`vim-at-work`).

**Real Vim is the judge.** `node scripts/vim-judge.mjs 'one ▮two' 'dw'` runs the `vim` on your PATH and answers. The stored answers are from Vim 9.1: look at `vim --version` first. The engine is right when it agrees, and only
then. `src/engine/vim/golden/*.json` keeps Vim's answers (made by `scripts/build-vim-golden.mjs`), so tests need no Vim. `scripts/vim-fuzz.mjs` compares the two on
random texts and keys. `scripts/vim-content.mjs [stage…]` runs every model answer, demonstration and question of the course through Vim.

**A key the box does not know is refused aloud** (`unknown: true`), never done halfway: "This practice box does not know that command yet", or the
title of the unit that explains it (`refused` in `skills.ts`; in `box/words.ts` `q:`, `q/` and Ctrl-z belong to `vim-rescue`, and `gc`, `gcc`, `gd` and `gD` to `vim-at-work`). Besides the commands with a `match` it knows
`<Space> <BS> <CR> + - _ | g_ gE ( ) g* g# gN gJ gI gp gP ]p X S Y U & g& [( ]) [{ ]} Ctrl-e Ctrl-y Ctrl-g gj gk`, the arrows, Home, End and Del in every
mode; in Insert mode Ctrl-h, Ctrl-t, Ctrl-d, Ctrl-o, Ctrl-c; on the `:` line `:& :j :> :< :y :pu :u :red :co :x :up :marks :set` (ic, noic, scs,
noscs, hls, nohls, sw) `:qa :qa!`.

## How a try is judged

The text decides, never the keys. Reached: nothing is half typed, the text is the goal, the mode is the task's (normal, so a learner is back in
Normal mode), and the cursor, selection, registers, `top`, `saved`, `quit` or `uses` fit where the task names them. With a `proof` the learner's keys are then played
on the second text.

- One press is one key; Shift and Ctrl are free. **Typed text** (`CommandEvent.typed`, Backspace included) and **command keys** (all others, Esc and what
  follows : or / too) are counted apart and shown apart.
- **Par** is the longest of `best` and `also`. A try is `par` at or under it, `near` up to par + max(2, floor(par / 5)), else `long`.
- **First try** means: reached without help and without starting again.
- In a `check` a task is right when it was a first try with at most floor(1.5 × par + 2) command keys and at most floor(1.5 × par + 5) typed ones.
  Once in each task, a change taken back with `u`, and the `u`, are left out, and the box says so. What `before` began counts from the learner's first key, and a try is
  never left without keys. 70, 85 and 100 percent right give one, two and three stars.
  Every check with tasks says it first: "A few keys more are fine. About twice as many do not count."
- After a failed check each missed task is done once with the keys shown. The next check takes other tasks for the same commands from the pool, in a new order.
- Time is never judged. It is shown only against the learner's own past, with the pause before the first key.

**The coach** speaks after a task, at most one thing, and only when the try was `long` or showed a slow habit: what it saw, the shorter way, and "Do it again the
short way". It names a command only when the short way that is shown uses it and the learner has met it (`ways` in `habits.ts`); else it says only
how many keys that way takes. It never speaks during a task. A digit costs two keys when ways are compared, so `www` and `3w` are the same to it.

## What Typid knows about a command

One note for each command (`src/engine/vimSkill.ts`) with up to three lights (`lightsOf`): **Know** — right on 2 days when asked what it does, or which one does this.
**Do** — reached a goal with it, first try, on 3 days. **Choose** — used it unasked in a mixed round, at par or near, on 2 days. A command is learned
when all lights it can earn are on. A miss takes that light off.

A command is *met* when its unit is finished, or the check of its stage is passed: both write its note.

After a try (`skills[0]` is what the task is about; `skillsUsed(events)` in `src/content/vim/match.ts` says what was used):
- guided: nothing is noted. Prompted: only good news is noted.
- **Do**, right: a first try, for each of the task's skills that was used. Miss: skipped or helped in an unaided task, a check or practice, for `skills[0]` only.
- **Choose** (unaided, check, mixed rounds): right for each of the task's skills used at par or near. Miss: the goal was reached without `skills[0]` and the try was long.
- Reached another way at par or near: nothing is noted.
- **Once more with the command** (`commandLeftOut`): when `skills[0]` was not used, a `do` step and a review ask for one more try with it, named but with the
  keys not shown. Used at the first go, that is a right Do for this command, so its review goes on. Not used: nothing. It asks once, and Next always leads on.
- **Know**: from questions, for each of their skills.
- **Review day** (`src/engine/review.ts`): goes on with a right Do (or a right Know where that is the only light) on the day it is due, and starts again with a miss.
  Days are the learner's calendar days, also when the clock changes: what falls due at eight this evening is asked, and answered, at any hour of today.

## Practice (`/vim/practice/`)

| Id | Name | What it trains |
|---|---|---|
| `review` | Today's reviews | commands that are due: asks for the light that is missing |
| `hop` | Target hop | moves: a letter lights up, be there; the best way is drawn after each |
| `edit` | Make the edit | choosing action and thing: start and goal shown, stars against par |
| `say` | Say it | a sentence ("change inside the quotes") to keys |
| `predict` | What does it do? | keys to result, four choices; works on a phone |
| `slow` | Drop the slow way | a long answer is played, find the short one; the learner's own habits first |
| `dot` | Dot drill | one clean change, then move and dot |
| `rescue` | Get unstuck | strange modes, half commands, wrong deletes |
| `macro` | Record it | recordings that also work on a second text |
| `lines` | One line, many changes | `:s`, `:g`, `:norm` with tempting near-misses |
| `job` | Real jobs | a longer text with a list of notes |
| `golf` | Fewest keys | twelve harder edits, as often as you like, best count kept |
| `daily` | Edit of the day | the same for everybody, the first finish counts |
| `free` | Free box | any text, your own too, with the coach on |

A round is 10 tasks (hop 12). Tasks come from commands the learner has met; somebody who has met none gets those of the first two stages. Rounds mix, except
where the mode is about one thing. Tasks seen today are kept in memory by id, so a round does not repeat them, and no request comes twice in one round while there are
others.

Reviews: at most 10 a day, the most overdue first, `essential` before `common` before `expert`; one task may review up to three due commands. After 7 days away the
hub says "Welcome back. Ten to warm up." and never shows how many are waiting. When the ten are done and more is due it says "That is enough for today. The
rest can wait." Reviews never lock Continue. A command whose tasks all need another one that was not met
gets the task that needs the fewest, with the keys one press away.

A round or a unit in which everything was skipped is not saved: it is no day of practice. In Say it an answer that was shown is not finished either.
A skip uses up nothing in the Edit of the day: the first finish is the one that is saved and stands in the calendar, "with help" when the keys were shown.
When a new day begins while a page is open, the reviews and the edit of that day come by themselves, but an edit that was begun is finished first.

## Pages

`/vim/` the hub: Continue, today's reviews, the habit to drop, the map of stages, how long the course is and from where on it can be used at work. `/vim/[unit]/`
a unit; its first step names what its tasks use from earlier units and the learner has not met, with links. `/vim/practice/` and `/vim/practice/[mode]/`.
`/vim/commands/` every command with its lights, fingers and a box to try it in; it prints as a cheat sheet. `/vim/certificate/` prints the Vim certificate once the exam is
passed (`progress.units["vim-exam"].checkPassed`); it says nothing about typing speed. `/vim/exit/` is for somebody who is stuck in Vim right now and never chose it: the keys that leave stand on the first
screen, at 375 x 667 too, then git, the messages of Vim, another editor for git, and three tasks to try it (`exit.ts`). It writes nothing down: whoever is there is no learner. Every line on it was tried in
Vim 9.1 and git 2.54, in a folder and a `HOME` made for that. The typing course, its counts, badges, certificates and "Continue" never count Vim units;
time, XP, days and the streak do.

**Continue** opens the first unit in course order that is not finished, without the stages whose check is passed or that the placement ("I know some Vim", on the hub) found
known (`vim.placed`). It never goes by the commands that were met: lessons and their questions write those too.

The keys of a command (`VimSkill.keys`) are drawn with `SkillKeys`, never through `Ticked`, which splits at backticks. A heading or a list item that gets the focus
from the page, for a screen reader, has no ring; everything one can tab to has one.

## The box

- One real `<textarea>` with the focus, its text drawn beside it by direct DOM. Characters come from `beforeinput` (insertText, insertCompositionText, insertLineBreak,
  deleteContentBackward, deleteWordBackward as Ctrl-w), chords and named keys from `keydown`. insertFromPaste is typed in Insert mode, at most 2,000 characters, and
  ignored elsewhere; drops are ignored. Key repeat works.
- A key with AltGraph on, or with Ctrl and Alt together, is a character and never a chord. After a dead key the box says "Your keyboard waits for one more key. Press
  Space." In Normal and Visual mode a letter outside a–z is read from `event.code` as on an English keyboard, and the box says so once. Commands follow the character
  typed, so Dvorak and Colemak work; a finger is shown only when the learner's layout has that character there.
- With the focus, Esc and the Ctrl chords Vim uses are the box's own (`preventDefault`), also when the task is done: a Ctrl-r too many must not reload the page. Cmd chords, Ctrl-Shift-P and F keys are never touched.
- **Tab leaves the box in Normal mode**, and types spaces in Insert mode; Ctrl-i is the jump. The first thing after the box is the button "Back to the text", then "Show me the
  keys", then "Start again". Under the box: "Tab: leave the box", in Insert mode "Esc, then Tab: leave the box".
- Without the focus a strip under the text says "The keys do not go here now. Click here or press Enter." The text is not dimmed: it must stay easy to read. While nothing on the page has the focus, any
  character and Ctrl-r, -d, -u, -f, -o put it back into the box, and the key counts when the cursor is in sight; Enter only brings the focus back. So does Esc, and it counts, for somebody who has been in
  the box and sees the cursor: they want to leave a mode. For everybody else Esc opens the site's list of commands. A click gives the focus and does not move the cursor.
- While Caps Lock is on, a line under the text says so.
- A long text is written smaller and with closer lines (`small.ts`), so that the text, the keys and the buttons stand in one window. In a guided task the keys come right under the text, then
  the buttons, then the keyboard; else the buttons come first.
- When a task is done: for 500 ms every key is swallowed; then Enter goes on, 1 does it again, 2 shows the short way, and other keys are ignored. The three are buttons too. 1 closes the help: the new go is done alone, and counts
  as such, though never as a first try. "Start again" in the middle of a go keeps the help that was taken.
- What costs something says so on its button: "This counts as help", and in a check "This counts as a miss".
- A task that ends by leaving Vim is only reached by the right way out: after a `:w` nothing is thrown away any more. The box then brings the text back, as it was at the start where it had to be
  thrown away or where there was nothing to save, and the go counts as one that was started again.
- Mode: words, cursor shape (block, line, underline) and colour. A polite live region says the mode when it changes. In a mode the learner has not met:
  "Visual mode. You learn this later. Press Esc." A mode that an answer of the task goes through counts as met.
- Two or more keys in Normal mode that spell the wanted text: "You are in Normal mode, so letters are commands. Press u, then i, then type." Never where a good answer
  presses the same keys as commands. While only spaces are wrong the box says where, and shows those too many as dots.
- The live region also says where a move went (the word or character on the same line, else the line) and what a changed line says now, and the keys when the
  learner asks for them. Typed letters are not repeated.
- In a low window the status line stays at the edge, and the page follows the cursor and the ring, at once and only as far as it must.
- Every picture in the box also works in forced colours (Windows contrast themes): cursor, selection, matches and marks are drawn with outlines and system colours there.
- The `+` slot lives in the box only: the page never reads or writes the computer's clipboard, and the lesson says so.
- The box judges and draws. It never writes to storage and never calls the coach; the lesson and practice players do both. It calls `useUi` `setHandsOn(true)` at the first key and
  false at the goal, on blur and on unmount.
- A phone gets a row of keys (Esc, Ctrl, `:`) and a note that a real keyboard is better.

## Stored

Finished units in `progress.units` under ids that start with `vim-` (bestWpm 0). Steps are **never** written to `progress.lessons`: older copies of the site would give typing
badges for them. What is half done is kept on this device only, in `localStorage` under `typid-vim-place` (`place.ts`): the place in a unit; a job with its text,
cursor, ticks, looks at the keys and count of keys, but never which keys; and a round of practice (below).

Notes in the `kv` table, never a new table or a new field of `Progress`: an older copy of the site would drop those from the learner's synced copy.

| Key | Value | Two devices |
|---|---|---|
| `vim.skill.<id>` | `VimKnowledge` | counts add up, lights as for keys, the later review |
| `vim.habit.<id>` | `VimHabitNote` | counts add up |
| `vim.best.<id>` | `VimBest`, for golf holes and jobs only; a job done with help has `helped` | without help first, then fewer keys, then less time |
| `vim.daily` | first finish of each day | the earlier one |
| `vim.placed` | stages the placement found known | the later placement |

Notes are written once for each finished task, never for each key. A finished round or unit calls `completeRun` once: kind `vim`, `learn: false`, an empty record as `unitRun` in
`features/learn/scoring.ts` makes it, mode = the unit id (`vim-words`) or `vim-practice-<mode id>`; stats wpm 0, raw 0, consistency null, chars all 0, accuracy = percent of tasks and
questions finished and not skipped; durationMs = the sum over tasks and steps, each at most 60 s for a task and 180 s for a step to read; info `{ unit or round, right, total }`. A round
left halfway is saved when at least 3 tasks were finished. A page that is closing cannot write to the database, so from the third task on (golf and the Edit of the day: from
the first) the round also stands in `localStorage`, and the next start of the site, or the next page about Vim, saves it with the time of its last task; when the browser cannot store it, it waits for the time after. It has a random name, `info.id`, so that it is
never saved twice, and a Web Lock for as long as its page is open, so that no other tab takes it.

## Files

    src/engine/vim/
      keys.ts marked.ts          keys and marked text
      index.ts                   createVim · press · run
      task.ts                    startTask(task) → VimState · isReached(task, state, events) · proves(task, keys) · keyCost(keys, events)
                                 → { command, typed } · rate(keys, par) · parOf(task) · withinCheck(task, keys, events)
      solver.ts                  shortestMove(lines, from, to, allowed, limit?) · shortestEdit(start, goal, allowed, limit?) → keys or null
      coach.ts                   findHabits(events, known) · advise({ task, events, keys, known })
      generate.ts                makers of tasks for hop, edit, say, predict, from an Rng
    src/engine/vimSkill.ts       what is known about one command
    src/content/vim/
      lessons/<stage>.ts         export const lessons: VimLessons
      pool/<stage>.ts            export const pool: VimPool        pool/index.ts  loadPool(stage), one chunk for each stage
      jobs.ts                    export const jobs: readonly VimJob[]
      exit.ts                    EXIT_TASKS, for /vim/exit/
      elsewhere.ts               ELSEWHERE · elsewhereOf(skill): what is different in VS Code and JetBrains, and when that was checked
      index.ts                   vimUnitSteps(id): VimUnit — imported by app/vim/[unit]/page.tsx only
      match.ts                   skillsUsed(events)
    src/features/vim/
      types.ts                   what the box takes and gives
      box/ learn/ practice/ hub/ commands/ certificate/ exit/
      store.ts                   reading and writing the notes above

Files in `lessons/`, `pool/`, `jobs.ts` and `exit.ts` import types only (`import type`), because plain Node reads them too. `shortestEdit` runs in scripts and, when the learner asks, in the Free box;
everywhere else the short way is the task's `best`.
