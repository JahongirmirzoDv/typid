"use client";

import { Lightbulb } from "lucide-react";
import type { Block, ReadStep as ReadStepDef } from "@/content/curriculum/types";
import css from "../lesson.module.css";
import { HandsPicture, Keycap, KeyPicture, boardOf, inFunctionRow, type StepContext } from "./shared";

/** A key or two is pointed at brightly; a whole row or zone is marked softly. */
const POINTED_AT_MOST = 2;

function KeyboardBlock({ block, ctx }: { block: Extract<Block, { type: "keyboard" }>; ctx: StepContext }) {
  const board = block.highlight.length > 0 ? boardOf(block.highlight[0]) : "main";
  const pointed = block.highlight.length <= POINTED_AT_MOST;
  return (
    <figure className="flex flex-col items-center gap-3">
      <KeyPicture
        ctx={ctx}
        board={board}
        next={pointed ? block.highlight : undefined}
        marked={pointed ? undefined : block.highlight}
        blank={block.blank}
        fingerColors={block.fingerColors}
        functionRow={block.highlight.some(inFunctionRow)}
        label={block.caption}
      />
      {block.caption && <figcaption className="text-center text-sm text-sub">{block.caption}</figcaption>}
    </figure>
  );
}

function BlockView({ block, ctx }: { block: Block; ctx: StepContext }) {
  switch (block.type) {
    case "p":
      return <p className="text-lg leading-relaxed text-text">{block.text}</p>;
    case "tip":
      return (
        <p className="flex gap-3 rounded-theme bg-surface p-4 leading-relaxed text-text">
          <Lightbulb aria-hidden className="mt-0.5 size-5 shrink-0 text-main" />
          <span>
            <span className="sr-only">Tip: </span>
            {block.text}
          </span>
        </p>
      );
    case "list":
      return (
        <ul className="list-disc space-y-2 pl-6 text-lg leading-relaxed text-text marker:text-main">
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      );
    case "keyboard":
      return <KeyboardBlock block={block} ctx={ctx} />;
    case "hands":
      return (
        <figure className="flex flex-col items-center gap-3">
          <HandsPicture active={block.highlight} labels />
          {block.caption && <figcaption className="text-center text-sm text-sub">{block.caption}</figcaption>}
        </figure>
      );
    case "keys":
      return (
        <div className="flex flex-wrap items-center gap-2">
          {block.keys.map((key, i) => (
            <Keycap key={i}>{key === "Mod" ? (ctx.legends === "mac" ? "Cmd" : "Ctrl") : key}</Keycap>
          ))}
        </div>
      );
  }
}

/**
 * An explanation to read. There is nothing to do, so the lesson player lets
 * the learner move on straight away.
 */
export function ReadStep({ step, ctx }: { step: ReadStepDef; ctx: StepContext }) {
  return (
    <div className={`mx-auto flex w-full max-w-3xl flex-col ${css.reading}`}>
      {step.blocks.map((block, i) => (
        <BlockView key={i} block={block} ctx={ctx} />
      ))}
    </div>
  );
}
