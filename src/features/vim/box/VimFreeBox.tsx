"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { press } from "@/engine/vim/index";
import { startTask } from "@/engine/vim/task";
import type { VimKey, VimState } from "@/engine/vim/types";
import { Button } from "@/ui";
import type { VimFreeBoxProps } from "../types";
import { BackToText } from "./BackToText";
import { Screen, type ScreenHandle } from "./Screen";
import { smallFor } from "./small";
import { TouchKeys } from "./TouchKeys";
import { CAME_BACK, isTyping, unmetNote, vimNote, Voice, type Note } from "./words";

/** A Vim with a text and no goal. */
export function VimFreeBox(props: VimFreeBoxProps) {
  return <FreeBox key={props.start} {...props} />;
}

function FreeBox({ start, autoFocus, met, onKey, onRestart }: VimFreeBoxProps) {
  const root = useRef<HTMLElement>(null);
  const screen = useRef<ScreenHandle>(null);
  const now = useRef<VimState | null>(null);
  const voice = useRef(new Voice());
  const [rows] = useState(() => Math.min(20, Math.max(4, start.split("\n").length + 1)));
  const [focused, setFocused] = useState(false);
  const [ctrl, setCtrl] = useState(false);

  const show = (state: VimState, note: Note | null) => {
    now.current = state;
    screen.current?.show(state, { note });
    root.current!.dataset.typing = String(isTyping(state.mode));
  };
  const onMount = useEffectEvent(() => show(startTask({ start }), null));
  useEffect(() => onMount(), []);

  const again = () => {
    screen.current?.pressed(null);
    voice.current.forget();
    show(startTask({ start }), null);
    screen.current?.focus();
    onRestart?.();
  };

  const take = (key: VimKey) => {
    const before = now.current!;
    const pressed = press(before, key);
    const left = pressed.state.quit !== null;
    const state = left ? press(before, "<Esc>").state : pressed.state;
    const later = unmetNote(state, met);
    const vim = vimNote(state, pressed.events);
    const note: Note | null = left ? CAME_BACK : vim?.tone === "error" || !later ? vim : { tone: "next", text: later };
    screen.current?.pressed(key);
    show(state, note);
    screen.current?.say(voice.current.after(before, state, pressed.events, note));
    onKey?.(key, { ...pressed, state }, before);
  };

  return (
    <section ref={root} aria-label="Practice box" className="group/box @container flex w-full flex-col gap-4">
      <Screen ref={screen} label="A text to try commands on. Practice box." rows={rows} autoFocus={autoFocus} small={smallFor(start.split("\n"), "alone")} onKey={take} onFocus={setFocused} onCtrlUsed={() => setCtrl(false)} />
      <TouchKeys
        ctrl={ctrl}
        onCtrl={(on) => {
          setCtrl(on);
          screen.current?.holdCtrl(on);
        }}
        onKey={(key) => screen.current?.send(key)}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackToText focused={focused} onBack={() => screen.current?.focus()} />
        <Button variant="ghost" onClick={again}>
          <RotateCcw aria-hidden className="size-4" />
          Start again
        </Button>
      </div>
    </section>
  );
}
