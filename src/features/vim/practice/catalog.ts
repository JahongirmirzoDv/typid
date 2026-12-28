/**
 * The ways to practise Vim, as a list: names, one sentence each, and how long a
 * round is (docs/VIM.md, "Practice"). Light on purpose, with no tasks and no
 * icons in it: the history of results names rounds with it.
 */

/** Tasks in a round. */
export const ROUND_TASKS = 10;
/** Letters to reach in a round of Target hop. */
export const HOP_TASKS = 12;

export type VimModeId =
  | "review"
  | "hop"
  | "edit"
  | "say"
  | "predict"
  | "slow"
  | "dot"
  | "rescue"
  | "macro"
  | "lines"
  | "job"
  | "golf"
  | "daily"
  | "free";

export interface VimModeInfo {
  /** URL slug; rounds are stored under `vimModeRun(id)`. */
  id: VimModeId;
  name: string;
  /** One sentence for its card. */
  summary: string;
  /** Name of the icon in lucide-react. */
  icon: string;
  /** Works on a phone, without a keyboard. */
  noKeyboard: boolean;
  /**
   * How many tasks one round has. `null` when there is no fixed number: as many
   * reviews as are due, a longer text, or a box that never ends.
   */
  tasks: number | null;
}

const mode = (id: VimModeId, name: string, icon: string, summary: string, over: Partial<VimModeInfo> = {}): VimModeInfo => ({
  id,
  name,
  summary,
  icon,
  noKeyboard: false,
  tasks: ROUND_TASKS,
  ...over,
});

export const VIM_MODES: readonly VimModeInfo[] = [
  mode("review", "Today's reviews", "RefreshCw", "The commands that are due today, before you forget them.", { tasks: null }),
  mode("hop", "Target hop", "Crosshair", "A letter lights up. Be there in a few keys.", { tasks: HOP_TASKS }),
  mode("edit", "Make the edit", "PencilLine", "See the text before and after, and pick your own way there."),
  mode("say", "Say it", "Quote", "Read a sentence like \"change inside the quotes\" and press its keys."),
  mode("predict", "What does it do?", "Brain", "Look at the keys and pick what the text will be.", { noKeyboard: true }),
  mode("slow", "Drop the slow way", "Gauge", "Watch a long way, then find the short one."),
  mode("dot", "Dot drill", "Repeat", "Make one clean change, then move and press the dot."),
  mode("rescue", "Get unstuck", "Undo2", "A strange mode, half a command, a wrong delete: get out of it."),
  mode("macro", "Record it", "Circle", "Record your keys once, and make them work on another text too."),
  mode("lines", "One line, many changes", "Rows3", "Change many places at once with one line that starts with a colon."),
  mode("job", "Real jobs", "FileText", "Work through a list of notes on a longer text.", { tasks: null }),
  mode("golf", "Fewest keys", "Trophy", "Twelve harder edits. Try again as often as you like, your best counts.", { tasks: null }),
  mode("daily", "Edit of the day", "CalendarDays", "One edit a day, the same for everybody. Your first finish counts.", { tasks: 1 }),
  mode("free", "Free box", "FolderOpen", "Any text, your own too. Tips come for commands you have learned already.", { tasks: null }),
];

const BY_ID: ReadonlyMap<string, VimModeInfo> = new Map(VIM_MODES.map((m) => [m.id, m]));

export function vimMode(id: string): VimModeInfo | undefined {
  return BY_ID.get(id);
}

const RUN_PREFIX = "vim-practice-";

/** The mode id a round's result is stored under. */
export function vimModeRun(id: VimModeId): string {
  return `${RUN_PREFIX}${id}`;
}

/** The practice mode of a stored result, or undefined when it was a unit. */
export function vimModeOfRun(run: string): VimModeInfo | undefined {
  return run.startsWith(RUN_PREFIX) ? vimMode(run.slice(RUN_PREFIX.length)) : undefined;
}
