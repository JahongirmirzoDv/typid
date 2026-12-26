/**
 * Course progress per stage, from the course list and the saved unit
 * progress. Pure: both are passed in.
 */

export interface StageRow {
  id: string;
  /** 0-based position of the stage in the course. */
  number: number;
  title: string;
  /** Units of the stage that count as learned. */
  done: number;
  total: number;
  /** Stars earned in the stage, tried units included. */
  stars: number;
  maxStars: number;
}

/**
 * One row per stage that has units, in course order. A unit counts once its
 * key check is passed; stars count as soon as they are earned.
 */
export function stageRows(
  stages: readonly { id: string; number: number; title: string }[],
  units: readonly { id: string; stage: string }[],
  progress: Readonly<Record<string, { checkPassed: boolean; stars: number } | undefined>>,
): StageRow[] {
  const rows: StageRow[] = [];
  for (const stage of stages) {
    const own = units.filter((u) => u.stage === stage.id);
    if (own.length === 0) continue;
    let done = 0;
    let stars = 0;
    for (const unit of own) {
      const p = progress[unit.id];
      if (!p) continue;
      if (p.checkPassed) done++;
      stars += p.stars;
    }
    rows.push({ id: stage.id, number: stage.number, title: stage.title, done, total: own.length, stars, maxStars: own.length * 3 });
  }
  return rows;
}

export interface CourseTotals {
  done: number;
  total: number;
  stars: number;
  maxStars: number;
  /** Share of the course learned, 0 to 1. */
  fraction: number;
}

export function courseTotals(rows: readonly StageRow[]): CourseTotals {
  const sum = (pick: (r: StageRow) => number) => rows.reduce((n, r) => n + pick(r), 0);
  const done = sum((r) => r.done);
  const total = sum((r) => r.total);
  return { done, total, stars: sum((r) => r.stars), maxStars: sum((r) => r.maxStars), fraction: total === 0 ? 0 : done / total };
}
