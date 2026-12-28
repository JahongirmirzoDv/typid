"use client";

import { ClipboardPaste, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { vimHabit, type VimHabit } from "@/content/vim/habits";
import { Button, Dialog, Segmented } from "@/ui";
import { VimFreeBox } from "../box";
import { useInSight } from "../learn/inSight";
import { noteHabit } from "../store";
import { FREE_TEXTS, OWN_LINES, ownText } from "./freeTexts";
import { FreeWatch } from "./freeWatch";

/** The coach speaks when the hands rest this long. */
const PAUSE_MS = 1500;

/** Any text to play with, and a coach that says something only after a pause. */
export function FreeView({ met }: { met: ReadonlySet<string> }) {
  const [id, setId] = useState(FREE_TEXTS[0].id);
  const [own, setOwn] = useState<ReturnType<typeof ownText>>(null);
  const [pasting, setPasting] = useState(false);
  const [tip, setTip] = useState<VimHabit | null>(null);
  const watch = useRef(new FreeWatch());
  const pause = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pause.current), []);
  const root = useRef<HTMLDivElement>(null);
  useInSight(root);

  const sample = FREE_TEXTS.find((t) => t.id === id);
  const start = sample?.text ?? own!.text;
  const change = (to: string) => {
    window.clearTimeout(pause.current);
    setTip(null);
    if (to === "own" && !own) setPasting(true);
    else setId(to);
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
            {sample ? sample.idea : own?.cut ? `Your text is long, so only its first ${OWN_LINES} lines are here.` : "This is your own text. It stays on this page and is not saved."}
          </p>
        )}
      </div>
      <VimFreeBox
        key={start}
        start={start}
        autoFocus
        met={met}
        onKey={(key, pressed, before) => {
          watch.current.take(key, pressed.state, before);
          window.clearTimeout(pause.current);
          pause.current = window.setTimeout(look, PAUSE_MS);
        }}
        onRestart={() => {
          window.clearTimeout(pause.current);
          setTip(null);
        }}
      />
      <PasteDialog
        open={pasting}
        onClose={() => setPasting(false)}
        onText={(text) => {
          setOwn(text);
          setId("own");
          setTip(null);
          setPasting(false);
        }}
      />
    </div>
  );
}

function PasteDialog({ open, onClose, onText }: { open: boolean; onClose(): void; onText(text: NonNullable<ReturnType<typeof ownText>>): void }) {
  const [raw, setRaw] = useState("");
  const text = ownText(raw);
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
          <textarea value={raw} onChange={(e) => setRaw(e.target.value)} rows={10} spellCheck={false} className="w-full rounded-theme border border-line bg-surface p-3 font-mono text-sm text-text" />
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
