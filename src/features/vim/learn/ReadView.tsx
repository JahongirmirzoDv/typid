"use client";

import { ArrowRight, Lightbulb } from "lucide-react";
import Link from "next/link";
import type { Block } from "@/content/curriculum/types";
import { ROW_ORDER } from "@/content/keys";
import { getLayout } from "@/content/layouts";
import type { VimBlock, VimStep } from "@/content/vim/types";
import { devicePlatform } from "@/features/editor-sim/dom";
import { resolveIsMac } from "@/features/editor-sim/keys";
import { inFunctionRow } from "@/features/learn/steps/shared";
import { Hands, KeyboardVisual } from "@/features/learn/visuals";
import { useHydrated } from "@/lib/useHydrated";
import { useSettings } from "@/store/settings";
import { Elsewhere } from "../Elsewhere";
import { Ticked } from "../Ticked";
import { CopyLines } from "./CopyLines";

/** The learner's own keyboard, for a picture of it. */
export function useKeyboard() {
  const layoutId = useSettings((s) => s.layout);
  const shape = useSettings((s) => s.shape);
  const six = useSettings((s) => s.sixFinger);
  const legendSetting = useSettings((s) => s.legends);
  const hydrated = useHydrated();
  const legends: "mac" | "pc" = hydrated && resolveIsMac(legendSetting, devicePlatform()) ? "mac" : "pc";
  return { layout: getLayout(layoutId), shape, legends, six };
}

/** A key or two is pointed at brightly; more of them are marked softly. */
const POINTED_AT_MOST = 2;

function KeyboardBlock({ block }: { block: Extract<Block, { type: "keyboard" }> }) {
  const { layout, shape, legends } = useKeyboard();
  const pointed = block.highlight.length <= POINTED_AT_MOST;
  return (
    <figure className="flex flex-col items-center gap-3">
      <KeyboardVisual
        layout={layout}
        shape={shape}
        legends={legends}
        next={pointed ? block.highlight : undefined}
        marked={pointed ? undefined : block.highlight}
        blank={block.blank}
        fingerColors={block.fingerColors}
        rows={block.highlight.some(inFunctionRow) ? ROW_ORDER : undefined}
        label={block.caption}
        className="mx-auto"
      />
      {block.caption && <figcaption className="text-center text-sm text-sub">{block.caption}</figcaption>}
    </figure>
  );
}

function BlockView({ block }: { block: VimBlock }) {
  switch (block.type) {
    case "p":
      return (
        <p className="text-lg leading-relaxed text-text">
          <Ticked text={block.text} />
        </p>
      );
    case "tip":
      return (
        <p className="flex gap-3 rounded-theme bg-surface p-4 leading-relaxed text-text">
          <Lightbulb aria-hidden className="mt-0.5 size-5 shrink-0 text-main" />
          <span>
            <span className="sr-only">Tip: </span>
            <Ticked text={block.text} />
          </span>
        </p>
      );
    case "list":
      return (
        <ul className="list-disc space-y-2.5 pl-6 text-lg leading-relaxed text-text marker:text-main">
          {block.items.map((item, i) => (
            <li key={i}>
              <Ticked text={item} />
            </li>
          ))}
        </ul>
      );
    case "keyboard":
      return <KeyboardBlock block={block} />;
    case "hands":
      return (
        <figure className="flex flex-col items-center gap-3">
          <Hands active={block.highlight} labels className="mx-auto" />
          {block.caption && <figcaption className="text-center text-sm text-sub">{block.caption}</figcaption>}
        </figure>
      );
    case "keys":
      return (
        <div translate="no" className="flex flex-wrap items-center gap-2 py-1">
          {block.keys.map((key, i) => (
            <kbd key={i} className="inline-flex h-11 min-w-11 items-center justify-center rounded-theme border border-b-2 border-line bg-surface-2 px-3 font-mono text-xl text-text">
              {key}
            </kbd>
          ))}
        </div>
      );
    case "copy":
      return <CopyLines label={block.label} lines={block.lines} />;
    case "link":
      return (
        <p>
          <Link href={block.href} prefetch={false} className="font-medium text-main underline-offset-4 hover:underline">
            {block.text}
            <ArrowRight aria-hidden className="ml-1.5 inline size-4" />
          </Link>
        </p>
      );
    case "elsewhere":
      return <Elsewhere skill={block.skill} />;
  }
}

/** Something to read. There is nothing to do, so the player lets the learner go on at once. */
export function ReadView({ step }: { step: Extract<VimStep, { kind: "read" }> }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      {step.blocks.map((block, i) => (
        <BlockView key={i} block={block} />
      ))}
    </div>
  );
}
