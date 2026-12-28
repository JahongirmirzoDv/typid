import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { VimKeys } from "../box/VimKeys";
import { Ticked } from "../Ticked";
import { TryLeaving } from "./TryLeaving";

/**
 * For somebody who sits in Vim right now and did not want to. The way out stands first and needs no scrolling.
 * Every line was tried in Vim 9.1 and git 2.54 on 29 December 2026; docs/VIM.md says how.
 */
const WAYS = [
  { keys: ":wq<CR>", title: "Save and leave", says: "Vim writes the file and closes." },
  { keys: ":q!<CR>", title: "Leave without saving", says: "What is not saved yet is thrown away. The file stays as it is." },
] as const;

/** What Vim says, and what to do. More than one thing to do means that it depends on what happened before. */
const MESSAGES: readonly (readonly [message: string, says: string | readonly string[]])[] = [
  ["E37: No write since last change", "Your text is not saved yet, so Vim does not want to leave. Type `:wq` to save it and leave, or `:q!` to throw it away."],
  ["E45: 'readonly' option is set", "You may read this file, but not change it. Leave with `:q!`. To keep what you typed, first save a copy in your home folder: `:w ~/copy.txt`. Do you see a help text? Type `:q` first: it closes the help, and your own file is there again."],
  ["recording @q", "You pressed `q`, and now Vim writes down every key you press. Press `Esc`, and then `q` once more. It does no harm, and you can leave as always."],
  [
    "E325: ATTENTION\nFound a swap file",
    [
      "Is the file open in another window? Press `q`, and use that window.",
      "Did you press `Ctrl-z` before? Then Vim only sleeps. Press `q`, type `fg` in the same terminal, and press `Enter`.",
      "Was Vim cut off? Press `r` and then `Enter`: it brings back the text you had not saved. Save it with `:wq`. Vim asks once more the next time you open the file: then press `d`, which deletes the old copy.",
    ],
  ],
  ["E492: Not an editor command", "One letter was wrong, or Caps Lock is on. Type the line again, in small letters. Do you see `^[` in the message? Then you are in Ex mode: the next line says how to get out."],
  ["Entering Ex mode", "You pressed a capital `Q`. Type `visual` and press `Enter`. Then leave as always."],
  ["E32: No file name", "Your text has no name yet. Type `:w ~/note.txt` to save it in your home folder, and then `:q`."],
];

const EDITORS: readonly (readonly [name: string, line: string, says: string])[] = [
  ["nano", "git config --global core.editor nano", "A small editor in the terminal. `Ctrl-o` and `Enter` save, and `Ctrl-x` leaves."],
  ["VS Code", 'git config --global core.editor "code --wait"', "Git waits until you close the tab with the message. The command `code` has to work in your terminal."],
];

function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="scroll-mt-6 text-xl font-semibold tracking-tight text-text">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function ExitPage() {
  return (
    <div className="max-w-3xl pb-16 pt-4 sm:pt-6">
      <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-4xl">How to get out of Vim</h1>
      <ol className="mt-4 flex flex-col gap-5 sm:mt-6">
        <li className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="text-lg text-text">1. Press Esc twice.</span>
          <VimKeys keys="<Esc><Esc>" />
        </li>
        <li>
          <p className="text-lg text-text">2. Type one of these two, and press Enter.</p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {WAYS.map(({ keys, title, says }) => (
              <li key={keys} className="rounded-theme bg-surface p-4">
                <VimKeys keys={keys} />
                <p className="mt-2 font-medium text-text">{title}</p>
                <p className="text-sub">{says}</p>
              </li>
            ))}
          </ul>
        </li>
      </ol>
      <p className="mt-4 text-sub">
        <Ticked text="You see what you type in the bottom line. Is Vim still there? Press `Esc` twice and type `:qa!`: it closes every window, and saves nothing." />
      </p>

      <Part id="git" title="Did git open Vim?">
        <div className="mt-3 space-y-4 leading-7 text-text">
          <p>Git wants a message that says what you changed. It opens Vim for that when you have not chosen another editor.</p>
          <ol className="list-decimal space-y-2 pl-6 marker:font-mono marker:text-sm marker:text-main">
            <li className="pl-1">
              <Ticked text="Press `i`. Now you can type." />
            </li>
            <li className="pl-1">Type your message in the first line. Leave the lines with # as they are: git does not use them.</li>
            <li className="pl-1">
              <Ticked text="Press `Esc`, type `:wq`, and press `Enter`." />
            </li>
          </ol>
          <p>
            <Ticked text="Does a message stand there already, as after a merge? Then `:wq` is all you need." />
          </p>
          <p>
            <Ticked text="You do not want to make the commit? Press `Esc`, type `:cq`, and press `Enter`. Git says that there was a problem with the editor, and makes no commit. Your files stay as they are. Was it a merge? Then type `git merge --abort` in the terminal too: it takes the merge back." />
          </p>
        </div>
      </Part>

      <Part id="messages" title="What does Vim say?">
        <dl className="mt-3 divide-y divide-line">
          {MESSAGES.map(([message, says]) => (
            <div key={message} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[15rem_minmax(0,1fr)]">
              <dt translate="no" className="whitespace-pre-line font-mono text-[0.95rem] leading-7 text-text">
                {message}
              </dt>
              <dd className="leading-7 text-sub">
                {typeof says === "string" ? (
                  <Ticked text={says} />
                ) : (
                  <ul className="list-disc space-y-1 pl-5">
                    {says.map((one) => (
                      <li key={one}>
                        <Ticked text={one} />
                      </li>
                    ))}
                  </ul>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </Part>

      <Part id="editor" title="Let git open another editor">
        <div className="mt-3 space-y-4 leading-7 text-text">
          <p>Type one of these lines in the terminal, once. After that git opens this editor and not Vim.</p>
          <dl className="space-y-4">
            {EDITORS.map(([name, line, says]) => (
              <div key={name}>
                <dt className="font-medium">{name}</dt>
                <dd>
                  <code translate="no" className="mt-1 block rounded-theme border border-line px-4 py-2 font-mono text-[0.95rem] break-words">
                    {line}
                  </code>
                  <p className="mt-1 text-sub">
                    <Ticked text={says} />
                  </p>
                </dd>
              </div>
            ))}
          </dl>
          <p>
            Or give the message with the command, and no editor opens:{" "}
            <code translate="no" className="font-mono text-[0.95rem]">
              git commit -m &quot;Fix the title&quot;
            </code>
          </p>
        </div>
      </Part>

      <Part id="try" title="Try it here">
        <p className="mt-3 text-text">This is a Vim that can break nothing. Click into the text, and leave it.</p>
        <TryLeaving />
      </Part>

      <p className="mt-12 border-t border-line pt-6 text-text">
        Vim is quick to use once you know it.{" "}
        <Link href="/vim/" className="inline-flex items-center gap-1.5 font-medium text-main underline-offset-4 hover:underline">
          Learn it from zero
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </p>
    </div>
  );
}
