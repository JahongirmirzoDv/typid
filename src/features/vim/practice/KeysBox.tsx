"use client";

import { useState, type ReactNode, type Ref } from "react";
import type { VimKey } from "@/engine/vim/types";
import { BackToText } from "../box/BackToText";
import { Screen, type ScreenHandle } from "../box/Screen";
import { TouchKeys } from "../box/TouchKeys";

/**
 * The picture of a Vim that is driven from outside, for the games that judge in their own way. `over` is drawn on top of
 * the text, and the buttons beside "Back to the text" are the children.
 */
export function KeysBox({ ref, label, rows, frozen, over, onKey, onFocusBox, children }: {
  ref: Ref<ScreenHandle> & { current?: ScreenHandle | null };
  label: string;
  rows: number;
  /** The answer is given: no more keys. */
  frozen: boolean;
  over?: ReactNode;
  onKey(key: VimKey, at: number): void;
  onFocusBox(): void;
  children: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  const [ctrl, setCtrl] = useState(false);
  return (
    <div className="group/box @container flex flex-col gap-5">
      <div className="relative">
        <Screen ref={ref} label={label} rows={rows} autoFocus onKey={onKey} onFocus={setFocused} onCtrlUsed={() => setCtrl(false)} />
        {over}
      </div>
      {!frozen && (
        <TouchKeys
          ctrl={ctrl}
          onCtrl={(on) => {
            setCtrl(on);
            ref.current?.holdCtrl(on);
          }}
          onKey={(key) => ref.current?.send(key)}
        />
      )}
      <div className="flex min-h-10 flex-wrap items-center gap-x-2 gap-y-3">
        {!frozen && <BackToText className="mr-2 basis-full @xl:basis-52" focused={focused} onBack={onFocusBox} />}
        {children}
      </div>
    </div>
  );
}
