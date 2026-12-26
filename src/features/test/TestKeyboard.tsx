"use client";

import dynamic from "next/dynamic";
import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { getLayout } from "@/content/layouts";
import type { Keystroke } from "@/features/typing";
import { useSettings } from "@/store/settings";
import { nextKeyCodes } from "./nextKeys";

// Loaded as its own chunk: most people test with the keyboard picture off.
const KeyboardVisual = dynamic(() => import("@/features/learn/visuals").then((m) => m.KeyboardVisual), {
  ssr: false,
  loading: () => <div className="h-44" aria-hidden />,
});

export interface TestKeyboardHandle {
  /** Feed it the typing area's `onKeystroke` events. */
  key(k: Keystroke): void;
}

function isMac(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
}

/**
 * The on-screen keyboard under the test. It flashes each key as it is pressed
 * and, when the setting asks for it, lights the key to press next. It keeps
 * its own state so a keystroke redraws the keyboard and nothing else.
 */
export function TestKeyboard({
  first,
  showNext,
  ref,
}: {
  /** The first character of the text. */
  first: string | null;
  /** Light the next key. */
  showNext: boolean;
  ref?: Ref<TestKeyboardHandle>;
}) {
  const layoutId = useSettings((s) => s.layout);
  const shape = useSettings((s) => s.shape);
  const legends = useSettings((s) => s.legends);
  const layout = getLayout(layoutId);

  const [state, setState] = useState<{ next: string | null; pressed: { code: string; correct: boolean; at: number } | null }>({
    next: first,
    pressed: null,
  });
  const presses = useRef(0);

  useImperativeHandle(
    ref,
    () => ({
      key(k) {
        presses.current += 1;
        setState({
          next: k.next,
          pressed: k.meta.code ? { code: k.meta.code, correct: k.correct, at: presses.current } : null,
        });
      },
    }),
    [],
  );

  return (
    <div className="dim-while-typing flex justify-center overflow-x-auto">
      <KeyboardVisual
        layout={layout}
        next={showNext ? nextKeyCodes(layout, state.next) : []}
        pressed={state.pressed}
        shape={shape}
        legends={legends === "auto" ? (isMac() ? "mac" : "pc") : legends}
        size="md"
        label="Keyboard"
      />
    </div>
  );
}
