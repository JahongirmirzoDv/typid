/**
 * The keyboard and hands pictures. Import them from here:
 *
 *   import { KeyboardVisual, Hands, NumpadVisual, FingerLegend } from "@/features/learn/visuals";
 */
export { KeyboardVisual, fingerLook, toneLook, type KeyEdge, type KeyLook } from "./KeyboardVisual";
export { Hands } from "./Hands";
export { NumpadVisual } from "./NumpadVisual";
export { FingerLegend } from "./FingerLegend";
export type { HandsProps, KeyTone, KeyboardVisualProps, NumpadVisualProps } from "./visual.types";
export {
  DEFAULT_ROWS,
  ISO_EXTRA_KEY,
  KEYBOARD_WIDTH,
  blankKeyName,
  bumpCodes,
  clusterGeometry,
  clusterKeyName,
  keyAccessibleName,
  keyLegend,
  keyboardGeometry,
  neighbourCode,
  numpadGeometry,
  rectForCode,
  rowEdgeCode,
  type Geometry,
  type KeyLegend,
  type KeyboardGeometry,
  type KeyboardGeometryOptions,
  type KeyboardShape,
  type PlacedKey,
  type Rect,
} from "./keyboard-geometry";
