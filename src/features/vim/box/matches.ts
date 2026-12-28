/** Where the last search matches, for marking it in the text. */
import { compile, matchLine, type CaseRules, type Pattern } from "@/engine/vim/pattern";
import { len } from "@/engine/vim/text";
import type { VimState } from "@/engine/vim/types";
import type { Look, Range } from "./picture";

/** The finder of the last pattern: the same one each time tells the surface that nothing has changed. */
let last: { of: string; find: Look["matches"] } | null = null;

export function matcherOf({ searchShown, options }: VimState): Look["matches"] {
  if (searchShown === null || !options.hlsearch) return null;
  const of = `${options.ignorecase} ${options.smartcase} ${searchShown}`;
  if (last?.of !== of) last = { of, find: finderOf(searchShown, options) };
  return last.find;
}

function finderOf(source: string, rules: CaseRules): Look["matches"] {
  let pattern: Pattern;
  try {
    pattern = compile(source, rules);
  } catch {
    return null;
  }
  return (line) => {
    const ranges: Range[] = [];
    const length = len(line);
    for (let col = 0; col <= length; ) {
      const found = matchLine([line], 0, col, pattern);
      if (!found) break;
      const end = found.endLine > 0 ? length : found.endCol;
      if (end > found.col) ranges.push([found.col, end]);
      col = Math.max(end, found.realCol + 1);
    }
    return ranges;
  };
}
