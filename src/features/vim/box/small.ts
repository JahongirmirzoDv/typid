/** Letters in one row of the box on a wide page: beside the goal, and alone. */
const LETTERS = { half: 46, alone: 70 } as const;
/** More rows than this in the usual size, and the text pushes the keys and the buttons out of the window. */
const MOST_ROWS = 12;

export type Small = keyof typeof LETTERS;

/** How a long text is drawn smaller, as in an editor. Undefined for one that fits as it is. */
export function smallFor(lines: readonly string[], place: Small): Small | undefined {
  const rows = lines.reduce((sum, line) => sum + Math.max(1, Math.ceil([...line].length / LETTERS[place])), 0);
  return rows > MOST_ROWS ? place : undefined;
}
