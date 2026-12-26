"use client";

import { FileText, Save, Trash2, Upload } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { deleteText, listTexts, saveText, type TextRow } from "@/store/db";
import { Button, Dialog, Switch, toast } from "@/ui";
import { customTokens, type CustomText } from "./build";

/** Bigger files than this are almost never plain text someone means to type. */
const MAX_FILE_BYTES = 1_000_000;

function wordCount(text: string): number {
  return customTokens(text).length;
}

function Body({
  initial,
  onUse,
  onCancel,
}: {
  initial: CustomText | null;
  onUse(custom: CustomText): void;
  onCancel(): void;
}) {
  const [text, setText] = useState(initial?.text ?? "");
  const [keepNewlines, setKeepNewlines] = useState(initial?.keepNewlines ?? false);
  const [title, setTitle] = useState("");
  const [saved, setSaved] = useState<TextRow[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const textId = useId();
  const titleId = useId();

  useEffect(() => {
    let live = true;
    listTexts()
      .then((rows) => live && setSaved(rows))
      .catch(() => live && setSaved([]));
    return () => {
      live = false;
    };
  }, []);

  const words = useMemo(() => wordCount(text), [text]);
  const savedWords = useMemo(() => new Map((saved ?? []).map((row) => [row.id, wordCount(row.text)])), [saved]);

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast("That file is too big. Pick a text file under 1 MB.", "error");
      return;
    }
    try {
      const content = await file.text();
      setText(content);
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, ""));
    } catch {
      toast("That file could not be read.", "error");
    }
  };

  const save = async () => {
    const name = title.trim() || text.trim().split(/\s+/).slice(0, 4).join(" ");
    try {
      const row = await saveText({ title: name, text }, Date.now());
      setSaved((rows) => [row, ...(rows ?? [])]);
      setTitle("");
      toast("Text saved.", "success");
    } catch {
      toast("The text could not be saved on this device.", "error");
    }
  };

  const remove = async (row: TextRow) => {
    try {
      await deleteText(row.id);
      setSaved((rows) => (rows ?? []).filter((r) => r.id !== row.id));
    } catch {
      toast("The text could not be deleted.", "error");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <label htmlFor={textId} className="mb-2 block text-sm text-sub">
          Paste or type the text you want to practise
        </label>
        <textarea
          id={textId}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={7}
          spellCheck={false}
          className="block w-full resize-y rounded-theme border border-line bg-surface p-3 font-mono text-sm text-text placeholder:text-sub"
          placeholder="Your text goes here."
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-xs tabular-nums text-sub">
            {words} {words === 1 ? "word" : "words"}
          </span>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,text/plain"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                void loadFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button size="sm" onClick={() => fileRef.current?.click()}>
              <Upload aria-hidden size={15} />
              Load a .txt file
            </Button>
          </div>
        </div>
      </div>

      <Switch
        checked={keepNewlines}
        onChange={setKeepNewlines}
        label="Keep line breaks"
        hint="Press Enter at the end of each line, as in a poem or a list."
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor={titleId} className="mb-2 block text-sm text-sub">
            Save it for later (optional)
          </label>
          <input
            id={titleId}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="A name for this text"
            className="block w-full rounded-theme border border-line bg-surface px-3 py-2 text-sm text-text placeholder:text-sub"
          />
        </div>
        <Button onClick={() => void save()} disabled={words === 0}>
          <Save aria-hidden size={16} />
          Save
        </Button>
      </div>

      {saved && saved.length > 0 && (
        <div>
          <p className="mb-2 text-sm text-sub">Your saved texts</p>
          <ul className="flex max-h-44 flex-col gap-1 overflow-auto">
            {saved.map((row) => (
              <li key={row.id} className="flex items-center gap-2 rounded-theme bg-surface px-3 py-2">
                <FileText aria-hidden size={16} className="shrink-0 text-sub" />
                <span className="min-w-0 flex-1 truncate text-sm text-text">{row.title}</span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-sub">{savedWords.get(row.id) ?? 0} words</span>
                <Button size="sm" variant="ghost" onClick={() => setText(row.text)} aria-label={`Use the saved text ${row.title}`}>
                  Use
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void remove(row)} aria-label={`Delete the saved text ${row.title}`}>
                  <Trash2 aria-hidden size={15} />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" disabled={words === 0} onClick={() => onUse({ text, keepNewlines })}>
          Start typing
        </Button>
      </div>
      {text.trim().length > 0 && words === 0 && (
        <p role="alert" className="text-sm text-error">
          There is nothing in this text a keyboard can type. Try another one.
        </p>
      )}
    </div>
  );
}

/** The dialog for custom mode: paste a text, load a .txt file, or pick one saved earlier. */
export function CustomTextDialog({
  open,
  initial,
  onUse,
  onClose,
}: {
  open: boolean;
  /** The text in use now, to start from. */
  initial: CustomText | null;
  onUse(custom: CustomText): void;
  onClose(): void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Your own text" wide>
      {/* Mounted only while open, so each opening starts from the current text and a fresh list. */}
      {open && <Body initial={initial} onUse={onUse} onCancel={onClose} />}
    </Dialog>
  );
}
