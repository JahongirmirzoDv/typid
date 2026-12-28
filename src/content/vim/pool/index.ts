/** More tasks and questions for practice, one chunk of the page for each stage. */
import type { VimPool, VimStageId } from "../types";

const LOAD: Readonly<Record<VimStageId, () => Promise<{ pool: VimPool }>>> = {
  start: () => import("./start"),
  move: () => import("./move"),
  type: () => import("./type"),
  grammar: () => import("./grammar"),
  aim: () => import("./aim"),
  objects: () => import("./objects"),
  search: () => import("./search"),
  visual: () => import("./visual"),
  registers: () => import("./registers"),
  travel: () => import("./travel"),
  shape: () => import("./shape"),
  ex: () => import("./ex"),
  macros: () => import("./macros"),
  master: () => import("./master"),
};

export async function loadPool(stage: VimStageId): Promise<VimPool> {
  return (await LOAD[stage]()).pool;
}
