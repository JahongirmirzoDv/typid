"use client";

import { useEffect, useState, type ReactNode } from "react";
import { FINGER_TOKEN, fingerLabel, keyName } from "@/content/keyboard";
import { HOME_CODES, KEYS } from "@/content/keys";
import { dvorak, qwerty } from "@/content/layouts";
import type { Finger, FingerName, KeyDef, Row } from "@/content/types";
import { PageHeader } from "@/ui";
import { Hands } from "./Hands";
import { KeyboardVisual, toneLook } from "./KeyboardVisual";
import { NumpadVisual } from "./NumpadVisual";
import type { KeyTone } from "./visual.types";

/* ------------------------------------------------------------------ */
/* The legend                                                           */
/* ------------------------------------------------------------------ */

const LEGEND: readonly (readonly [FingerName, string])[] = [
  ["pinky", "Pinky"],
  ["ring", "Ring"],
  ["middle", "Middle"],
  ["index", "Index"],
  ["thumb", "Thumb"],
];

/** Swatch per finger token (`FINGER_TOKEN`). */
const SWATCH: Readonly<Record<string, string>> = {
  "finger-1": "bg-finger-1",
  "finger-2": "bg-finger-2",
  "finger-3": "bg-finger-3",
  "finger-4": "bg-finger-4",
  "finger-thumb": "bg-finger-thumb",
};

/**
 * Which colour is which finger. The two hands mirror each other, so one row
 * of five covers both.
 */
export function FingerLegend({ className = "" }: { className?: string }) {
  return (
    <ul
      aria-label="Finger colours"
      className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-sub [print-color-adjust:exact] ${className}`}
    >
      {LEGEND.map(([name, label]) => (
        <li key={name} className="flex items-center gap-1.5">
          <span aria-hidden className={`h-3 w-3 rounded-[3px] ${SWATCH[FINGER_TOKEN[`left-${name}`]]}`} />
          {label}
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* The review gallery at /dev/visuals/                                  */
/*                                                                      */
/* It lives here because a page file is a server component and cannot   */
/* hand click handlers to the pictures; this is the one client file of  */
/* the visuals that nothing else in the set imports.                    */
/* ------------------------------------------------------------------ */

const ALL_ROWS: readonly Row[] = ["function", "number", "top", "home", "bottom", "modifier"];

const TONE_NAMES: readonly (readonly [KeyTone, string])[] = [
  ["none", "none: not learned yet"],
  ["weak", "weak"],
  ["ok", "ok"],
  ["good", "good"],
];

/** A made-up mastery state, the same on every visit. */
const SAMPLE_TONES: Readonly<Record<string, KeyTone>> = Object.fromEntries(
  KEYS.filter((k) => k.kind === "char").map((k, i): [string, KeyTone] => {
    if (k.row === "home") return [k.code, "good"];
    if (k.row === "top") return [k.code, i % 3 === 0 ? "weak" : "ok"];
    if (k.row === "bottom") return [k.code, i % 2 === 0 ? "ok" : "none"];
    return [k.code, "none"];
  }),
);

/** Keys the gallery presses over and over, right and wrong in turn. */
const PRESSES: readonly (readonly [code: string, correct: boolean])[] = [
  ["KeyJ", true],
  ["KeyK", false],
  ["Space", true],
  ["Enter", false],
];

const PAD_PRESSES: readonly (readonly [code: string, correct: boolean])[] = [
  ["Numpad5", true],
  ["Numpad9", false],
  ["NumpadAdd", true],
  ["Numpad0", false],
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-16">
      <h2 className="mb-6 text-xl font-semibold text-text">{title}</h2>
      <div className="flex flex-col gap-10">{children}</div>
    </section>
  );
}

function Demo({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <figure className="flex flex-col gap-3">
      <figcaption>
        <span className="font-medium text-text">{title}</span>
        {note && <span className="mt-0.5 block text-sm text-sub">{note}</span>}
      </figcaption>
      {children}
    </figure>
  );
}

/** Three sample mastery lights for the corner of a key: place, finger, fluency. */
function sampleLights(key: KeyDef): ReactNode {
  if (key.kind !== "char") return null;
  const lit = key.row === "home" ? 3 : key.row === "top" ? 2 : key.row === "bottom" ? 1 : 0;
  return (
    <span className="flex gap-[0.14em]">
      {[0, 1, 2].map((i) => (
        <span key={i} className={`h-[0.36em] w-[0.36em] rounded-full ${i < lit ? "bg-success" : "bg-sub/40"}`} />
      ))}
    </span>
  );
}

/** Every state of the keyboard, hands and number-pad pictures on one page, for review. */
export function VisualsGallery() {
  const [beat, setBeat] = useState(0);
  const [clickedKey, setClickedKey] = useState<string | null>(null);
  const [clickedPad, setClickedPad] = useState<string | null>(null);
  const [picked, setPicked] = useState<Finger | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setBeat((n) => n + 1), 800);
    return () => window.clearInterval(timer);
  }, []);

  const press = (list: typeof PRESSES) => {
    if (beat === 0) return null;
    const [code, correct] = list[(beat - 1) % list.length];
    return { code, correct, at: beat };
  };
  const pressed = press(PRESSES);
  const padPressed = press(PAD_PRESSES);

  return (
    <div className="pb-16">
      <PageHeader
        title="Keyboard and hands pictures"
        lead="Every state of the pictures used in lessons, recall, the mastery map and the printable chart."
      />

      <Section title="Keyboard">
        <Demo title="Default">
          <KeyboardVisual layout={qwerty} />
        </Demo>

        <Demo title="Next key" note="The key to press is filled with the accent colour.">
          <KeyboardVisual layout={qwerty} next={["KeyE"]} />
        </Demo>

        <Demo title="Next key with Shift" note="Capital T: Right Shift and T are both lit.">
          <KeyboardVisual layout={qwerty} next={["KeyT", "ShiftRight"]} />
        </Demo>

        <Demo title="Marked keys" note="The home row is outlined. E is the next key.">
          <KeyboardVisual layout={qwerty} marked={HOME_CODES} next={["KeyE"]} />
        </Demo>

        <Demo title="Finger colours">
          <KeyboardVisual layout={qwerty} fingerColors />
          <FingerLegend />
        </Demo>

        <Demo title="Finger colours with marked and next keys">
          <KeyboardVisual layout={qwerty} fingerColors marked={HOME_CODES} next={["KeyU"]} />
        </Demo>

        <Demo title="Blank" note="No legends. The bumps on the F and J positions stay.">
          <KeyboardVisual layout={qwerty} blank />
        </Demo>

        <Demo
          title="Blank and clickable"
          note={
            <>
              Every key is a button. Tab into the keyboard, then use the arrow keys.{" "}
              <span className="text-text" aria-live="polite">
                {clickedKey ? `You chose ${keyName(qwerty, clickedKey) || "the extra key"}.` : "Nothing chosen yet."}
              </span>
            </>
          }
        >
          <KeyboardVisual layout={qwerty} blank onKeyClick={setClickedKey} next={clickedKey ? [clickedKey] : undefined} />
        </Demo>

        <Demo title="Blank with one key lit" note="What key is this?">
          <KeyboardVisual layout={qwerty} blank next={["KeyK"]} />
        </Demo>

        <Demo title="Clickable with legends">
          <KeyboardVisual layout={qwerty} onKeyClick={setClickedKey} marked={clickedKey ? [clickedKey] : undefined} />
        </Demo>

        <Demo title="Tones">
          <KeyboardVisual layout={qwerty} tones={SAMPLE_TONES} />
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-sub">
            {TONE_NAMES.map(([tone, name]) => {
              const look = toneLook(tone);
              return (
                <li key={tone} className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className={`h-4 w-4 rounded-[4px] ${look.bg} ${
                      look.edge ? `border-2 ${look.edge.dashed ? "border-dashed" : ""} ${look.edge.border}` : ""
                    }`}
                  />
                  {name}
                </li>
              );
            })}
          </ul>
        </Demo>

        <Demo title="Extra content in a key" note="Three sample mastery lights drawn by renderKey.">
          <KeyboardVisual layout={qwerty} renderKey={sampleLights} />
        </Demo>

        <Demo
          title="Pressed"
          note="A flash on the key just pressed: green for right, red with an outline for wrong. This one replays on its own."
        >
          <KeyboardVisual layout={qwerty} pressed={pressed} />
        </Demo>

        <Demo title="Shifted legends">
          <KeyboardVisual layout={qwerty} shifted next={["ShiftLeft"]} />
        </Demo>

        <Demo title="Mac legends" note="Mac names, and option and command in Mac order.">
          <KeyboardVisual layout={qwerty} legends="mac" />
        </Demo>

        <Demo title="ISO shape" note="A short left Shift with an extra key beside it, and a tall Enter.">
          <KeyboardVisual layout={qwerty} shape="iso" />
        </Demo>

        <Demo title="ISO shape with finger colours, marks and presses">
          <KeyboardVisual
            layout={qwerty}
            shape="iso"
            fingerColors
            marked={["Enter", "IntlBackslash"]}
            pressed={pressed}
          />
        </Demo>

        <Demo title="ISO shape, blank and clickable, Enter next">
          <KeyboardVisual layout={qwerty} shape="iso" blank next={["Enter"]} onKeyClick={setClickedKey} />
        </Demo>

        <Demo title="ISO shape with Mac legends and tones">
          <KeyboardVisual
            layout={qwerty}
            shape="iso"
            legends="mac"
            tones={{ ...SAMPLE_TONES, Enter: "weak", Backspace: "none", Space: "good" }}
          />
        </Demo>

        <Demo title="With the function row">
          <KeyboardVisual layout={qwerty} rows={ALL_ROWS} fingerColors />
        </Demo>

        <Demo title="Some rows only" note="The home row, then the three letter rows.">
          <KeyboardVisual layout={qwerty} rows={["home"]} marked={HOME_CODES} />
          <KeyboardVisual layout={qwerty} rows={["top", "home", "bottom"]} fingerColors />
        </Demo>

        <Demo title="Another layout" note="Dvorak: the legends come from the layout.">
          <KeyboardVisual layout={dvorak} />
        </Demo>

        <Demo title="Sizes" note="Small, medium (the default) and large.">
          <KeyboardVisual layout={qwerty} size="sm" next={["KeyF"]} />
          <KeyboardVisual layout={qwerty} size="md" next={["KeyF"]} />
          <KeyboardVisual layout={qwerty} size="lg" next={["KeyF"]} />
        </Demo>
      </Section>

      <Section title="Hands">
        <div className="grid gap-10 md:grid-cols-2">
          <Demo title="Default">
            <Hands />
          </Demo>
          <Demo title="With names">
            <Hands labels />
          </Demo>
          <Demo title="One finger in use" note="Left middle finger.">
            <Hands active={["left-middle"]} />
          </Demo>
          <Demo title="Two fingers in use" note="Right pinky on Shift, left index on the key.">
            <Hands active={["left-index", "right-pinky"]} labels />
          </Demo>
          <Demo title="Thumbs in use">
            <Hands active={["left-thumb", "right-thumb"]} />
          </Demo>
          <Demo title="Right answer">
            <Hands feedback={{ finger: "left-index", correct: true }} />
          </Demo>
          <Demo title="Wrong answer">
            <Hands active={["left-index"]} feedback={{ finger: "right-ring", correct: false }} />
          </Demo>
          <Demo title="Wrong answer on a thumb">
            <Hands feedback={{ finger: "right-thumb", correct: false }} labels />
          </Demo>
          <Demo
            title="Clickable"
            note={
              <>
                Which finger presses F?{" "}
                <span className="text-text" aria-live="polite">
                  {picked === null
                    ? "Pick a finger."
                    : picked === "left-index"
                      ? "Yes, the left index finger."
                      : `Not the ${fingerLabel(picked)}. Try again.`}
                </span>
              </>
            }
          >
            <Hands
              onFingerClick={setPicked}
              feedback={picked ? { finger: picked, correct: picked === "left-index" } : null}
            />
          </Demo>
        </div>
        <Demo title="Sizes" note="Small, medium (the default) and large.">
          <Hands size="sm" active={["right-index"]} />
          <Hands size="md" active={["right-index"]} />
          <Hands size="lg" active={["right-index"]} labels />
        </Demo>
        <Demo title="Legend">
          <FingerLegend />
        </Demo>
      </Section>

      <Section title="Number pad">
        <div className="grid grid-cols-2 gap-10 sm:grid-cols-3 lg:grid-cols-4">
          <Demo title="Default">
            <NumpadVisual />
          </Demo>
          <Demo title="Next key">
            <NumpadVisual next={["Numpad8"]} />
          </Demo>
          <Demo title="Finger colours">
            <NumpadVisual fingerColors />
          </Demo>
          <Demo title="Finger colours, next">
            <NumpadVisual fingerColors next={["NumpadEnter"]} />
          </Demo>
          <Demo title="Blank">
            <NumpadVisual blank />
          </Demo>
          <Demo
            title="Blank and clickable"
            note={
              <span aria-live="polite">{clickedPad ? `You chose ${keyName(qwerty, clickedPad)}.` : "Nothing chosen yet."}</span>
            }
          >
            <NumpadVisual blank onKeyClick={setClickedPad} next={clickedPad ? [clickedPad] : undefined} />
          </Demo>
          <Demo title="Pressed" note="Replays on its own.">
            <NumpadVisual pressed={padPressed} />
          </Demo>
          <Demo title="Small">
            <NumpadVisual size="sm" next={["Numpad5"]} />
          </Demo>
        </div>
      </Section>
    </div>
  );
}
