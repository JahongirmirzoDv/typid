/** Props for the keyboard and hands pictures used across lessons, recall and stats. */
import type { ReactNode } from "react";
import type { Finger, KeyDef, Layout, Row } from "@/content/types";

export type KeyTone = "none" | "weak" | "ok" | "good";

export interface KeyboardVisualProps {
  layout: Layout;
  /** Codes of keys to light up as "press this next". */
  next?: readonly string[];
  /** Codes of keys to mark softly (home row, a finger's zone, keys already learned). */
  marked?: readonly string[];
  /** Per-key colouring for maps and heatmaps, by code. */
  tones?: Readonly<Record<string, KeyTone>>;
  /** The key just pressed and whether it was right; `at` changes on every press so the flash replays. */
  pressed?: { code: string; correct: boolean; at: number } | null;
  /** Tint every key with its finger's colour. */
  fingerColors?: boolean;
  /** Draw keys with no legends: the blank keyboard used for recall. */
  blank?: boolean;
  /** Show the shifted legend of each character key. */
  shifted?: boolean;
  /** Rows to draw, top to bottom. Default: number, top, home, bottom, modifier. */
  rows?: readonly Row[];
  shape?: "ansi" | "iso";
  legends?: "mac" | "pc";
  /** Makes keys clickable and focusable (recall exercises). */
  onKeyClick?(code: string): void;
  /** Extra content drawn inside a key, e.g. the three mastery lights. */
  renderKey?(key: KeyDef): ReactNode;
  size?: "sm" | "md" | "lg";
  /** Accessible name. */
  label?: string;
  className?: string;
}

export interface HandsProps {
  /** Fingers to highlight in their own colour. */
  active?: readonly Finger[];
  /** Makes each finger a button (finger quiz). */
  onFingerClick?(finger: Finger): void;
  /** Marks one finger right or wrong after an answer. */
  feedback?: { finger: Finger; correct: boolean } | null;
  /** Write each finger's name under it. */
  labels?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export interface NumpadVisualProps {
  next?: readonly string[];
  pressed?: { code: string; correct: boolean; at: number } | null;
  fingerColors?: boolean;
  blank?: boolean;
  onKeyClick?(code: string): void;
  size?: "sm" | "md";
  className?: string;
}
