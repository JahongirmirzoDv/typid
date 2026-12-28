"use client";

import { ClipboardPaste, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { vimHabit, type VimHabit } from "@/content/vim/habits";
import type { VimState } from "@/engine/vim/types";
import { isTouchOnly } from "@/features/editor-sim/dom";
import { Button, Dialog, Segmented } from "@/ui";
import { VimFreeBox } from "../box";
import { useInSight } from "../learn/inSight";
import { noteHabit } from "../store";
import { FREE_TEXTS, leftText, ownText, type OwnText } from "./freeTexts";
import { FreeWatch } from "./freeWatch";

/** The coach speaks when the hands rest this long. */
const PAUSE_MS = 1500;

/** Any text to play with, and a coach that says something only after a pause. */
export function FreeView({ met }: { met: ReadonlySet<string> }) {
  const [id, setId] = useState(FREE_TEXTS[0].id);
  const [own, setOwn] = useState<OwnText | null>(null);
  /** The learner's own text as it was when they went to look at a sample. */
  const [left, setLeft] = useState<string | null>(null);
  /** Goes up with every text that is chosen: each one gets a new box. */
  const [turn, setTurn] = useState(0);
  const [pasting, setPasting] = useState(false);
  const [tip, setTip] = useState<VimHabit | null>(null);
  const watch = useRef(new FreeWatch());
  const now = useRef<VimState | null>(null);
  const pause = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pause.current), []);
  const root = useRef<HTMLDivElement>(null);
  useInSight(root);

  const toBox = () => {
    // On a touch screen the focus would open the keyboard over the text.
    if (!isTouchOnly()) root.current?.querySelector<HTMLElement>(".vb-input")?.focus({ preventScroll: true });
  };
  // Not left to the new box: a dialog that closes after it gives the focus back to its button.
  useEffect(() => {
    if (turn > 0) toBox();
  }, [turn]);

  const sample = FREE_TEXTS.find((t) => t.id === id);
  const start = sample?.text ?? left ?? own!.text;
  const show = (what: string) => {
    window.clearTimeout(pause.current);
    setTip(null);
    now.current = null;
    setId(what);
    setTurn(turn + 1);
  };
  const change = (to: string) => {
    if (to === id) return toBox();
    if (to === "own" && !own) return setPasting(true);
    if (id === "own" && now.current) setLeft(leftText(now.current));
    show(to);
  };

  const look = () => {
    const habit = watch.current.look(met);
    if (!habit) return;
    setTip(vimHabit(habit) ?? null);
    void noteHabit(habit, "seen", Date.now());
  };

  return (
    <div ref={root} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Text" value={id} options={[...FREE_TEXTS.map((t) => ({ value: t.id, label: t.name })), { value: "own", label: "My own text" }]} onChange={change} />
        {id === "own" && (
          <Button variant="ghost" size="sm" onClick={() => setPasting(true)}>
            <ClipboardPaste aria-hidden className="size-4" />
            Another text
          </Button>
        )}
      </div>
      {/* A tip takes the place of the idea, which has room for both, so that it moves nothing when it comes. */}
      <div role="status" className="flex min-h-44 flex-col justify-center sm:min-h-24">
        {tip ? (
          <div className="flex items-start justify-between gap-4 rounded-theme bg-surface p-4">
            <div>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium text-text">
                {tip.name}
                <code className="rounded bg-surface-2 px-2 py-0.5 font-mono text-sm font-normal text-main">{tip.better}</code>
              </p>
              <p className="mt-1 text-text">{tip.say}</p>
            </div>
            <Button variant="ghost" size="sm" aria-label="Close the tip" onClick={() => setTip(null)}>
              <X aria-hidden className="size-4" />
            </Button>
          </div>
        ) : (
          <p className="text-sub">
            {sample?.idea ?? own?.cut ?? "This is your own text. It stays on this page and is not saved."}
          </p>
        )}
      </div>
      <VimFreeBox
        key={turn}
        start={start}
        autoFocus
        met={met}
        onKey={(key, pressed, before) => {
          now.current = pressed.state;
          watch.current.take(key, pressed.state, before);
          window.clearTimeout(pause.current);
          pause.current = window.setTimeout(look, PAUSE_MS);
        }}
        onRestart={() => {
          window.clearTimeout(pause.current);
          setTip(null);
          now.current = null;
          // The start of a text of one's own is as it was pasted.
          setLeft(null);
        }}
      />
      <PasteDialog
        open={pasting}
        onClose={() => setPasting(false)}
        onText={(text) => {
          setOwn(text);
          setLeft(null);
          show("own");
          setPasting(false);
        }}
      />
    </div>
  );
}

function PasteDialog({ open, onClose, onText }: { open: boolean; onClose(): void; onText(text: OwnText): void }) {
  const [raw, setRaw] = useState("");
  const text = ownText(raw);
  const area = useRef<HTMLTextAreaElement>(null);
  // What is pasted then takes the place of the old text.
  useEffect(() => {
    if (open) area.current?.select();
  }, [open]);
  return (
    <Dialog open={open} onClose={onClose} title="Practise on your own text" wide>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (text) onText(text);
        }}
      >
        <label className="flex flex-col gap-2">
          <span className="text-sub">Paste or type a text. It stays in your browser: we do not see it, and it is gone when you leave the page.</span>
          <textarea ref={area} value={raw} onChange={(e) => setRaw(e.target.value)} rows={10} spellCheck={false} className="w-full rounded-theme border border-line bg-surface p-3 font-mono text-sm text-text" />
        </label>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="primary" disabled={!text}>
            Use this text
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
