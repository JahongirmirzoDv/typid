/**
 * Asks real Vim what some keys do. The practice engine in `src/engine/vim/` is
 * written to give the same answers, and the committed files in
 * `src/engine/vim/golden/` hold Vim's own, so the tests need no Vim.
 *
 *   node scripts/vim-judge.mjs 'one ▮two' 'dw'          one case, printed
 *   node scripts/vim-judge.mjs < cases.json > out.json   many cases
 *
 * A case is { text, keys }. In `text`, ▮ stands before the character under the
 * cursor. Keys are written as in Vim's help: <Esc> <CR> <C-r> <BS> <lt>.
 *
 * Vim runs with its own defaults and the few settings below, which are those of
 * the course (docs/VIM.md, "Which Vim"). It reads no vimrc and writes no file
 * beside the answers.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const CURSOR = "▮";
export const ANCHOR = "▯";

/** The settings of the course on top of Vim's defaults. The engine's defaults say the same. */
export const SETTINGS =
  "set autoindent nojoinspaces shiftwidth=2 softtabstop=2 expandtab scrolloff=0 nrformats=bin,hex startofline wrapscan " +
  "noignorecase nosmartcase backspace=indent,eol,start textwidth=0 formatoptions= nofoldenable noswapfile nomodeline belloff=all " +
  "magic nogdefault matchpairs=(:),{:},[:] nohlsearch clipboard= selection=inclusive virtualedit= whichwrap=b,s undolevels=1000";

/** The lines of a window in the course: what Ctrl-d, H, M and L go by. */
export const WINDOW_LINES = 20;

/** Splits marked text into its lines and the place of the cursor (counted from 0, in characters). "▯" is the other end of a selection. */
export function parseMarked(marked) {
  if (marked.includes(ANCHOR)) {
    const swapped = marked.replace(CURSOR, "").replace(ANCHOR, CURSOR);
    return { ...parseMarked(marked.replace(ANCHOR, "")), anchor: parseMarked(swapped).cursor };
  }
  const lines = marked.split("\n");
  const line = lines.findIndex((l) => l.includes(CURSOR));
  if (line < 0) return { lines, cursor: [0, 0] };
  const col = [...lines[line].slice(0, lines[line].indexOf(CURSOR))].length;
  lines[line] = lines[line].replace(CURSOR, "");
  return { lines, cursor: [line, col] };
}

const vimString = (s) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
/** Keys in <Esc> notation as a Vim string: only names of keys keep their "<". */
const vimKeys = (keys) => vimString(keys).replace(/<(lt|Esc|CR|BS|Del|Tab|Space|Up|Down|Left|Right|Home|End|C-[^>])>/g, "\\<$1>");

const PRELUDE = `
set nocompatible
${SETTINGS}
set nomore shortmess=aoOstTWAIcCFS
let g:out = []
let g:snap = {}
function! Slots()
  let regs = {}
  for r in split('"0123456789-abcdefghijklmnopqrstuvwxyz', '\\zs')
    let regs[r] = [getreg(r), getregtype(r)]
  endfor
  return regs
endfunction
function! Snap()
  let p = getcurpos()
  let g:snap = {'mode': mode(1), 'line': line('.') - 1, 'col': charcol('.') - 1, 'want': p[4], 'vline': line('v') - 1, 'vcol': charcol('v') - 1, 'top': line('w0') - 1}
  " A waiting operator runs on nothing when it is left, and ">" then moves the line: its text counts now.
  if g:snap.mode =~# '^no'
    let g:snap.lines = getline(1, '$')
    let g:snap.regs = Slots()
  endif
endfunction
noremap <F12> <Cmd>call Snap()<CR><C-\\><C-n>
noremap! <F12> <Cmd>call Snap()<CR><C-\\><C-n>
function! Nothing(kind)
endfunction
" With keys waiting, Vim puts a whole word in at once and calls its first letter the last change. Somebody at the
" keyboard types letter by letter, and with this Vim does so too.
autocmd InsertCharPre * let v:char = v:char
function! Case(id, lines, l, c, keys)
  silent! only!
  silent! %bwipeout!
  ${SETTINGS}
  " What ; and . would repeat from the case before: nothing.
  call setcharsearch({'char': ''})
  set operatorfunc=Nothing
  normal! g@l
  exe 'resize ' . ${WINDOW_LINES}
  let s:ul = &undolevels
  set undolevels=-1
  call setline(1, a:lines)
  let &undolevels = s:ul
  for r in split('abcdefghijklmnopqrstuvwxyz0123456789-"/', '\\zs')
    silent! call setreg(r, [])
  endfor
  call setreg('"', '')
  let @/ = ''
  delmarks!
  clearjumps
  call cursor(1, 1)
  call setcharpos('.', [0, a:l + 1, a:c + 1, 0])
  normal! m'
  clearjumps
  let g:snap = {}
  let v:errmsg = ''
  " Not in a try: there an error would end the case, where Vim only drops the rest of a macro.
  " <Ignore>: after "fx" Vim looks one key ahead, and a command that fails throws a mapped key away.
  call feedkeys(a:keys . "\\<Ignore>\\<F12>", 'xt!')
  let snap = g:snap
  let snap.pending = empty(g:snap)
  " Leave whatever is still open, so that one case cannot reach into the next.
  if reg_recording() !=# ''
    call feedkeys('q', 'xt')
  endif
  let row = {'id': a:id, 'lines': get(snap, 'lines', getline(1, '$')), 'snap': snap, 'regs': get(snap, 'regs', Slots()), 'search': @/, 'error': v:errmsg}
  call writefile([json_encode(row)], g:outfile, 'a')
  call feedkeys("\\<C-\\>\\<C-n>", 'xt')
endfunction
`;

/** Commands that leave Vim or touch files. They are never run here. (-Z keeps Vim from starting programs.) */
const NOT_JUDGED = /ZZ|ZQ|<C-z>|:[%.,$\d'<>+\-a]*(q|quit|wq|x|xit|w|write|up|update|e|edit|r|read|qa|qall|wa|wqa|xa|sp|split|vs|vsplit|new|enew|b|bn|bp|bd|so|source|sh|shell|term|terminal|cd)\b[^<]*<CR>/;
/** What these repeat cannot be cleared between two cases, so each has a Vim of its own. */
const ALONE = /&|@[:@]|<C-a>|:[^<]*s\/\/|[/?][^<]*~|<C-r>[.:/]/;
/** Vim's own clipboard is the computer's. Slot y stands in for it, so that nobody's clipboard is read or changed. */
const CLIPBOARD = "y";
const withoutClipboard = (keys) => keys.replace(/"[+*]/g, `"${CLIPBOARD}`).replace(/<C-r>[+*]/gi, `<C-r>${CLIPBOARD}`);
/** Cases for one Vim. Several Vims run side by side when there are more. */
const BATCH = 400;

const answer = (r) => ({
  lines: r.lines,
  cursor: r.snap.pending ? null : [r.snap.line, r.snap.col],
  mode: r.snap.pending ? null : r.snap.mode,
  ...(r.snap.pending ? { pending: true } : { want: r.snap.want, anchor: [r.snap.vline, r.snap.vcol], top: r.snap.top }),
  // A recorded key that stands for nothing comes back as an inner code of Vim's.
  registers: Object.fromEntries(
    Object.entries(r.regs)
      .map(([name, [text, type]]) => [name, [text.replace(/\uFFFD\uFFFD5/g, ""), type]])
      .filter(([, [text]]) => text !== ""),
  ),
  search: r.search,
  ...(r.error ? { error: r.error } : {}),
});

/** One Vim for some cases. A case that Vim did not get past is left out, with everything after it. */
async function runVim(calls, timeout) {
  const dir = mkdtempSync(join(tmpdir(), "vim-judge-"));
  try {
    const script = join(dir, "cases.vim");
    const outfile = join(dir, "out.jsonl");
    writeFileSync(outfile, "");
    writeFileSync(script, `scriptencoding utf-8\n${PRELUDE}\nlet g:outfile = ${vimString(outfile)}\n${calls.join("\n")}\nqa!\n`);
    await new Promise((done, fail) => {
      // Vim leaves at once when its input ends, so the pipe stays open until it has finished by itself.
      // -Z: no shell commands.
      const vim = spawn("vim", ["-Z", "-N", "-u", "DEFAULTS", "-i", "NONE", "-n", "--not-a-term", "-T", "dumb", "-S", script], {
        cwd: dir,
        stdio: ["pipe", "ignore", "ignore"],
        env: { ...process.env, LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8", LINES: "40", COLUMNS: "100" },
      });
      const timer = setTimeout(() => vim.kill("SIGKILL"), timeout);
      vim.on("error", fail);
      vim.on("close", () => {
        clearTimeout(timer);
        done();
      });
    });
    return readFileSync(outfile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Real Vim's answer for each case: the lines, the cursor (from 0), the mode as Vim
 * names it ("n", "no" for a waiting operator, "i", "v", "V", "\u0016", "R", "c") and
 * the registers with their type. `pending: true`: the keys end where Vim waits for
 * one more character. `skipped: true`: the keys leave Vim or touch files.
 * `missing: true`: Vim did not come back from them.
 */
export async function judge(cases, { timeout = 10_000 } = {}) {
  const out = new Array(cases.length);
  const todo = [];
  cases.forEach((c, i) => {
    if (NOT_JUDGED.test(c.keys)) {
      out[i] = { skipped: true };
      return;
    }
    const { lines, cursor } = parseMarked(c.text);
    const uses = c.keys !== withoutClipboard(c.keys);
    todo.push({ i, uses, alone: ALONE.test(c.keys), call: `call Case(${i}, [${lines.map(vimString).join(", ")}], ${cursor[0]}, ${cursor[1]}, ${vimKeys(withoutClipboard(c.keys))})` });
  });
  const together = todo.filter((t) => !t.alone);
  const batches = todo.filter((t) => t.alone).map((t) => [t]);
  for (let k = 0; k < together.length; k += BATCH) batches.push(together.slice(k, k + BATCH));
  const work = async () => {
    for (let batch = batches.shift(); batch; batch = batches.shift()) {
      let rest = batch;
      while (rest.length > 0) {
        const rows = await runVim(rest.map((t) => t.call), timeout);
        for (const r of rows) out[r.id] = answer(r);
        const stuck = rest.findIndex((t) => out[t.i] === undefined);
        if (stuck < 0) break;
        // One case stopped this Vim: name it, and go on with the next one.
        out[rest[stuck].i] = { missing: true };
        rest = rest.slice(stuck + 1);
      }
    }
  };
  await Promise.all([work(), work(), work(), work(), work(), work()]);
  for (const { i, uses } of todo) {
    const registers = uses ? out[i]?.registers : undefined;
    if (registers?.[CLIPBOARD]) {
      registers["+"] = registers[CLIPBOARD];
      delete registers[CLIPBOARD];
    }
  }
  return out;
}

/** The version that judged, for the golden files. */
export function vimVersion() {
  const text = spawnSync("vim", ["--version"], { encoding: "utf8" }).stdout ?? "";
  const main = /Vi IMproved ([\d.]+)/.exec(text)?.[1];
  const patches = /Included patches: ([\d\-, ]+)/.exec(text)?.[1]?.trim();
  return main ? `Vim ${main}, patches ${patches ?? "none"}` : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [text, keys] = process.argv.slice(2);
  const cases = keys !== undefined ? [{ text: text.replace(/\\n/g, "\n"), keys }] : JSON.parse(readFileSync(0, "utf8"));
  const answers = await judge(cases);
  if (keys === undefined) process.stdout.write(`${JSON.stringify(answers, null, 1)}\n`);
  else {
    const [a] = answers;
    if (a.skipped || a.missing) {
      console.log(a.skipped ? "Not judged: these keys leave Vim, touch files or start programs." : "Vim did not come back from these keys.");
      process.exit(1);
    }
    const shown = a.lines?.map((l, i) => (a.cursor?.[0] === i ? [...l].slice(0, a.cursor[1]).join("") + CURSOR + [...l].slice(a.cursor[1]).join("") : l));
    console.log((shown ?? ["no answer"]).join("\n"));
    console.log(`-- mode ${JSON.stringify(a.mode)}${a.pending ? " (in the middle of a command)" : ""} registers ${JSON.stringify(a.registers)}${a.error ? ` error ${a.error}` : ""}`);
  }
}
