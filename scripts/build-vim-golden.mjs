/**
 * Asks real Vim about a chosen list of cases and keeps its answers in
 * `src/engine/vim/golden/<theme>.json`, so that the tests of the practice engine
 * need no Vim. Differences found by `scripts/vim-fuzz.mjs --save` are in
 * `golden/found.json`; their cases are asked again here too.
 *
 *   node scripts/build-vim-golden.mjs                every theme
 *   node scripts/build-vim-golden.mjs motions ex     only these
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { judge, vimVersion } from "./vim-judge.mjs";

const FOLDER = fileURLToPath(new URL("../src/engine/vim/golden/", import.meta.url));

// ---------------------------------------------------------------- texts
const PROSE = "The quick, brown fox can't jump.  It is\ntired today! Is it? Yes";
const CODE = "function add(a, b) {\n  const sum = a + b;\n  if (sum > 10) {\n    log(\"big\", sum);\n  }\n  return sum;\n}";
const PARAS = "First line here.\nSecond line.\n\nThird one\n  indented line\nlast of it\n\n\nThe end. Really.";

/** The text with the cursor before each of these characters, counted through the whole text. */
const at = (text, ...places) => places.map((p) => [...text].slice(0, p).join("") + "▮" + [...text].slice(p).join(""));
/** Every text with every line of keys. */
const all = (texts, keys) => texts.flatMap((text) => keys.map((k) => [text, k]));
/** One text, many lines of keys. */
const on = (text, ...keys) => keys.map((k) => [text, k]);
const numbered = (n, from = 1) => Array.from({ length: n }, (_, i) => `line ${i + from}`).join("\n");
const tall = (n, cursorLine) => numbered(n).split("\n").map((l, i) => (i === cursorLine - 1 ? `▮${l}` : l)).join("\n");

const WORD_TEXTS = [
  "▮one two-three  four", "one ▮two-three  four", "one two▮-three  four", "one two-three▮  four", "one two-three  fou▮r",
  "▮  one two", "a▮\n\nb c", "▮\n\nb", "last ▮word\n  next line", "last wor▮d\n\n\n  next", "x\n▮", "▮café naïve», grün 日本語テキスト ok", "caf▮é, ünï 日本 x",
];

const THEMES = {
  motions: () => [
    ...all(WORD_TEXTS, ["w", "b", "e", "ge", "W", "B", "E", "gE", "2w", "3e", "2b", "5w", "2ge", "h", "l", "3l", "0", "$", "^", "<BS>", "2 ", "g_"]),
    ...all(at(PROSE, 0, 8, 17, 33, 39, 45, 52, 58), [")", "(", "2)", "2(", "}", "{"]),
    ...all(at(PARAS, 0, 20, 30, 31, 45, 70, 71, 72, 80, 88), ["}", "{", "2}", "2{", ")", "(", "3)"]),
    ...all(at(CODE, 0, 12, 19, 21, 40, 46, 60, 66, 71, 78, 93, 98), ["%", "[(", "])", "[{", "]}", "2[{"]),
    ...on("a b ▮c d e c", "fc", "fx", "tc", "Fa", "Ta", "tc;", "fc;", "2fc", "fe;", "Fa,", "tctc", "t c", "2f ", "3f ", "f ;;,", "f ;,,", "t ;;", "T ;;", "t ;,", "F 2;", "f 2,"),
    ...on("x(a(▮b)c)y", "f)", "t)", "2t)", "2f);", "t);", "t)2;", "T(;", "T(2;"),
    ...on("longer line here\nab\n▮\nanother long line\nxy", "k", "j", "2k", "2kk", "3k", "9j", "9k", "$j", "$kk", "$2kk"),
    ...on("longer line h▮ere\nab\n\nanother long line\nxy", "jjj", "j", "2j", "3j", "4j", "5j", "$jjj", "$3j", "jljj", "$hjjj", "3jk", "G", "gg", "2G", "3gg", "9G", "Gk", "$G", "3Gk", "+", "2+", "-", "<CR>", "3_", "_", "j-", "4j-", "9_", "9|", "99|j", "|", "3|jjj", "$jkh"),
    ...on("  one\n    two▮ x\n\ttab here\n  日本語 text\nplain", "j", "jj", "jjj", "k", "gg", "G", "3G", "4G$", "0jj", "$jj", "$jjj", "+", "-", "^j^j", "j0lj", "jlljj", "jj$k", "jjllk", "jjlllk", "jjj$kk"),
    ...on("one\ntwo\nthree\nfo▮ur\nfive", "50%", "1%", "100%", "20%", "21%", "gg60%", "3H", "M", "L", "H", "2L", "9L", "9H", "3L"),
    ...on("aa bb ▮cc", "<Left>", "<Right>", "<Home>", "<End>", "2<Left>", "l$", "$l", "3h", "9h", "99l", "<Up>", "<Down>"),
    ...on("/* one\n * tw▮o */ (a[b{c}d])", "%", "$%", "$h%", "0%", "f[%", "f{%", "$F}%", "gg%"),
    ...on("if (a) {\n  \"(\" ▮b (c\n    d) e\n}", "%", "f(%", "G%", "gg%", "gg$%", "k%", "j$%", "gg%%", "0%"),
    ...on("no brackets ▮here\n()", "%", "j%", "gg$%"),
    ...on("a.b. c.  D! e?) f.\" g\n\n  h. i ▮j.", "(", "((", "(((", ")", "gg)", "gg))", "gg)))", "gg5)", "(((((", "gg4)"),
  ],

  operators: () => [
    ...all(WORD_TEXTS, ["dw", "de", "db", "dge", "cwX<Esc>", "ceX<Esc>", "cbX<Esc>", "yw", "ye", "d2w", "2dw", "c2wX<Esc>", "dW", "dB", "cWX<Esc>", "d$", "D", "C!<Esc>", "d0", "d^", "x", "X", "3x", "2X", "sZ<Esc>", "dw.", "yb", "y0P", "y$P"]),
    ...all(["one\n▮two\nthree\nfour", "▮one\n  two\nthree", "one\ntwo\n  thr▮ee", "▮alone", "a\n▮\nb", "a\n  ▮x y\n\nb"],
      ["dd", "2dd", "d2d", "5dd", "ddp", "ddP", "yyp", "yyP", "2yyp", "3yyP", "ccX<Esc>", "2ccX<Esc>", "SX<Esc>", "Yp", "dj", "dk", "2dj", "cjX<Esc>", "ckX<Esc>", "yjP", "ykP", "dG", "dgg", "yGP", "yggP", ">>", "<<", "2>>", ">j", "ddu", "dd.", "dd.u", "ddjp", "J", "3J", "gJ", "gUU", "guu", "g~~", "gU2w", "d2k", "dH", "dL"]),
    ...all(at(PARAS, 5, 17, 30, 31, 45, 70), ["d}", "d{", "c}X<Esc>", "y}P", "d)", "d(", "2d}", "y{P", ">}", "gU}", "c{X<Esc>", "d2}"]),
    ...all(at(CODE, 0, 12, 15, 19, 33, 46, 66), ["d%", "c%X<Esc>", "y%P", "d]}", "d[{", "d])", "d[(", "dvj", "dVw", "d2]}"]),
    ...on("say (▮one, two, three) now", "dt,", "df,", "dt)", "d2t,", "2df,", "ct,X<Esc>", "cf)X<Esc>", "dF(", "dT(", "dtx", "yt)P", "dt,.", "dt,;", "df,.", "f,d;", "f,d,", "f,;d,", "gUt)", "ct,X<Esc>w.", "d3f,"),
    ...on("say (one, two▮, three) now", "dF ", "dT ", "dvh", "dve", "dvb", "d<C-v>j", "dv$", "dVh", "d0x", "d0.", "yT(P", "yF(P"),
    ...on("one two\n  three▮ four\nfive", "dvj", "dvk", "dv0", "yvjP", "dvG", "d<C-v>k", "dVj", "cvjX<Esc>", "d<C-v>gg", "y<C-v>kP", "dv}", "dv{", "dvw", "dv2w", "dVe"),
    ...on("  if x:\n  ▮  y = 1\n\n\tz = 2\nend", ">>", "3>>", "<<", "2<<", ">3j", ">2j.", ">>.", "3>>u", "<3j", ">G", ">gg", ">>>>", ">j2.", "2>j", "<G", "<<<<<<", "j>>", "jj>>", "jj<<", "jj>><<", ">>3."),
    ...on("aBc ▮dEf gHi", "~", "3~", "9~", "g~w", "g~iw", "gUw", "guiw", "gUiw", "gU$", "gu0", "g~$", "gUU.", "g~~u", "gUgU", "gugu", "g~g~", "~.", "3~.", "~u", "2~2.", "gUaw"),
    ...on("stra▮ße ÿ éÀ ǆ", "~", "g~~", "gUU", "guu", "0~~~", "gUiw", "5~", "9~"),
    ...on("one ▮two three four\nfive six", "dwdwu", "dwu", "dwuu", "dwu<C-r>", "2dw.", "dw3.", "d2w.", "3dw", "c2wX Y<Esc>w.", "cwX<Esc>w.", "cwX<Esc>.", "cwlonger word<Esc>0.", "cw<Esc>", "cw<Esc>.", "5dw", "c5wX<Esc>", "d4w", "d5w", "y5wP", "dwP", "dwp", "dwPu", "dbP", "dwwP"),
    ...on("foo   ▮   bar", "cwX<Esc>", "cw<Esc>", "c2wX<Esc>", "dw", "diw", "ciwX<Esc>", "daw", "caw<Esc>", "cWX<Esc>", "2cwX<Esc>", "ceX<Esc>"),
    ...on("foo▮ bar", "cwX<Esc>", "c2wX<Esc>", "cWX<Esc>", "dw", "x", "rX", "s_<Esc>"),
    ...on("foo ba▮r", "cwX<Esc>", "dw", "dw.", "x.", "xp", "Xp", "xP", "rX", "3rX", "r<CR>", "~~", "a!<Esc>", "i!<Esc>", "D.", "5x", "5X", "ylp", "yhp", "dlP", "dh.", "d<Left>", "d<Right>", "c<End>X<Esc>", "d<Home>", "d<BS>", "d "),
    ...on("one\ntw▮o", "dl", "d2l", "dj", "dk", "2dd", "3dk", "d2j", "yj", "x.", "d$x", "D$", "dw", "d3w", "J", "2J", "dh", "d3h", "d<Down>", "d<Up>"),
    ...on("▮one\ntwo", "dh", "dk", "db", "d0", "d-", "d+", "d<CR>", "d_", "2d_", "c_X<Esc>", "y+P", "d2+", "dge", "yge", "d<BS>", "d{", "d(", "d^", "X"),
    ...on("one two ▮\nthree", "dw", "cwX<Esc>", "d2w", "yw", "d2e", "dwi_<Esc>"),
    ...on("a▮(b)\nc", "d%", "d`a", "d'a", "dfx", "dn", "d/zz<CR>", "d<Esc>x", "2d<Esc>x", "dx", "dd2.", "dy", "yd", "c<Esc>x", "dgx", "diz", "dzz"),
    ...on("▮a b\nc d\ne f\ng h", "dGu", "dwjdwuu", "dwjdwuuu<C-r>", "dw.j.uu<C-r><C-r>", "ddpu", "yyjpkkuu", "ddjuk", "2ddu<C-r>", "xjxkxuuu", "xjxkxuuu2<C-r>", "xxx2u", "xxx9u", "xu<C-r><C-r>"),
  ],

  objects: () => [
    ...all(WORD_TEXTS, ["diw", "daw", "ciwX<Esc>", "yiwP", "diW", "daW", "d2iw", "d2aw", "d3iw", "viwd", "v2iwd", "vawd", "c2iwX<Esc>"]),
    ...all(at(CODE, 9, 12, 13, 15, 17, 18, 19, 20, 27, 46, 60, 61, 71, 76, 78, 84, 88, 93, 98, 101, 110), ["di(", "da(", "di{", "da{", "ci{X<Esc>", "ci(X<Esc>", "yi{P", "vi{d", "vi(d", "d2i{", "d2a{", "va{o", ">i{"]),
    ...all(at("print('a', \"b c\", 'it\\'s', x)", 0, 6, 7, 8, 9, 10, 12, 13, 15, 16, 18, 20, 22, 24, 28), ["di\"", "da\"", "di'", "da'", "ciqX<Esc>", "ci\"X<Esc>", "vi\"d", "yi'P", "2di\"", "va'd"]),
    ...all(["<div id=\"a\">\n  <b>bo▮ld</b> <i/>text\n</div>", "<ul><li>o▮ne</li><li>two</li></ul>", "<a><▮b></b></a>", "a <p>x</p▮> b", "no tag ▮here", "<br><b class='x>y'>q▮</b>", "<A>x<B>▮y</B></A>", "<a>▮ <b>x</b></a>"],
      ["dit", "dat", "citX<Esc>", "vitd", "vitit<Esc>", "v2itd", "vititd", "vatatd", "yitP", "d2it", "d2at", "vitatd"]),
    ...all(at(PARAS, 5, 20, 30, 31, 45, 70, 71, 72, 88), ["dip", "dap", "cipX<Esc>", "yipP", "d2ip", "d2ap", "vipd", "vapd", "v2ipd", "vipipd", "vapapd", ">ip", "gUip", "d3ip", "yapP", "d9ap"]),
    ...all(at(PROSE, 0, 8, 31, 32, 33, 39, 45, 51, 52, 53, 58), ["dis", "das", "cisX<Esc>", "yisP", "visd", "vasd", "d2is", "d2as", "vasasd", "visisd"]),
    ...on("f(a, ▮[b, <c>], {d})", "di[", "da[", "di]", "di<", "da>", "dib", "daB", "diB", "ci[X<Esc>", "2di[", "di<.", "di[u", "d2i(", "yi[p", "vi[o<Esc>", "vi[lx", "va[a(d", "vi[i[i[d", "f<lt>di<lt>", "f<lt>ci>X<Esc>", "f{ci}X<Esc>", "f{da}"),
    ...on("x ▮y (a) (b)\n(c)", "di(", "da(", "ci(X<Esc>", "ci(X<Esc>.", "dib.", "2di(", "vi(d", "yi(p", "$di(", "$ci(X<Esc>j."),
    ...on("a = {\n  b: 1,\n    ▮c: 2\n}", "di{", "ci{x: 1<Esc>", "ci{<Esc>", "yi{p", "da{", "vi{", "vi{y", "vi{i{y", "va{y", "vi{>", ">i{", ">i{.", ">a{", "di{u", "ci{one<CR>two<Esc>", "ci{X<Esc>u", "d2i{", "ggdi{", "Gdi{", "gg$di{"),
    ...on("a {▮\n}\nb {\n\n}\nc { }", "di{", "ci{X<Esc>", "jjdi{", "jjci{X<Esc>", "jjjdi{", "Gdi{", "Gci{X<Esc>", "yi{P", "jjyi{P", "vi{d", "da{"),
    ...on("  (one\n   two▮\n  three)", "di(", "ci(X<Esc>", "da(", "yi(P", "vi(<Esc>", "vi(U", "di(.", "dib"),
    ...on("say \"one\" and \"t▮wo\" or", "di\"", "da\"", "ci\"X<Esc>", "f di\"", "f da\"", "0di\"", "0ci\"X<Esc>", "0da\"", "$di\"", "$ci\"X<Esc>", "va\"d", "vi\"d", "v2i\"d", "2di\"", "0f\"di\"", "di\".", "ci\"X<Esc>0.", "vi\"i\"d", "yi\"$p", "vlli\"d", "vi\"a\"d"),
    ...on("\"\" ▮x \"\"", "di\"", "ci\"X<Esc>", "0di\"", "0ci\"X<Esc>", "$di\"", "$ci\"X<Esc>", "0da\"", "vi\"d"),
    ...on("no q'uote ▮here", "di'", "da'", "ci\"X<Esc>", "vi\"", "yi`"),
    ...on("one two th▮ree  \n  four five\n\nsix", "daw", "daw.", "d2aw", "d3aw", "d4aw", "d9aw", "diw.", "diwdiw", "ciwX<Esc>bb.", "cawX<Esc>", "cawX <Esc>b.", "vawawd", "viwiwd", "viwiwiwd", "viwawd", "vbiwd", "vbawd", "vbbawd", "vhhiwd", "d2iw.", "yawP", "yiwwviwp", "c3iwX<Esc>"),
    ...on("▮\n\ntext\n", "daw", "diw", "dap", "dip", "das", "dis", "viwd", "vawd", "2daw", "ciwX<Esc>", "j2dap", "jdip", "Gdap", "Gdip", "yap", "vipj"),
  ],

  insert: () => [
    ...all(["one ▮two", "▮one", "on▮e", "▮", "  indent▮ed\nnext"], ["iX<Esc>", "aX<Esc>", "IX<Esc>", "AX<Esc>", "oX<Esc>", "OX<Esc>", "3iX<Esc>", "2aXY<Esc>", "3oX<Esc>", "2OX<Esc>", "3AX<Esc>", "2IX<Esc>", "gIX<Esc>", "i<Esc>", "a<Esc>", "o<Esc>", "O<Esc>", "iX<Esc>.", "aX<Esc>.", "AX<Esc>.", "oX<Esc>.", "OX<Esc>..", "iX<Esc>3.", "3iX<Esc>.", "3iX<Esc>2.", "oX<Esc>2.", "iX<CR>Y<Esc>", "iX<CR>Y<Esc>.", "aX<CR>Y<Esc>u", "RXY<Esc>", "3RX<Esc>", "R<Esc>", "RXYZ<Esc>.", "iX", "aX", "R"]),
    ...on("one two▮ three", "a!<BS><Esc>", "a!<BS><BS>?<Esc>", "a!<C-w><Esc>", "a!<C-w><C-w><Esc>", "a x y<C-w>z<Esc>", "a x y<C-u>z<Esc>", "a x y<C-u><C-u>z<Esc>", "a x y<C-u>z<Esc>.", "a x y<C-w>z<Esc>.", "a x<C-u>y<Esc>u", "a x<C-u>y<Esc>uu", "i<C-w><Esc>", "i<C-u><Esc>", "A<C-w><C-w><C-w><C-w><C-w><Esc>", "i<Del><Del><Esc>", "A<Del><Esc>", "A<BS><BS><Esc>.", "s<BS><BS><Esc>", "ia<Left>b<Esc>", "ia<Left>b<Esc>u", "ia<Left>b<Esc>uu", "ia<Left>b<Esc>.", "ia<Right>b<Esc>", "ia<Home>b<Esc>", "ia<End>b<Esc>", "3ia<Left>b<Esc>", "3ia<Left><Esc>", "ia<Left><Esc>.", "i<Left><Left>x<Esc>.", "i<Right><Right>x<Esc>u", "i<Home>x<End>y<Esc>uu"),
    ...on("  one▮\nlonger line\n\nend", "i<CR><Esc>", "a<CR>x<Esc>", "a<CR><Esc>", "a<CR><CR>x<Esc>", "A<CR>  y<CR>z<Esc>", "o  x<CR><BS>y<Esc>", "o<BS>x<Esc>", "o<BS><BS>x<Esc>", "o<BS><BS><BS>x<Esc>", "o<C-u>x<Esc>", "o<C-w>x<Esc>", "ox<C-u>y<Esc>", "0i<BS>x<Esc>", "j0i<BS><Esc>", "jI<BS>x<Esc>", "ji<C-u><Esc>", "j0i<C-w><Esc>", "j0i<C-u><Esc>", "jj<BS>", "jji<BS>x<Esc>", "jji<Tab>x<Esc>", "A<Tab>x<Esc>", "I<Tab>x<Esc>", "0i<Tab><Tab><BS>x<Esc>", "0i   <BS>x<Esc>", "0i   <BS><BS>x<Esc>", "a <Tab><BS><BS>x<Esc>", "jA<Up>x<Esc>", "A<Down>x<Esc>", "A<Down><Down>x<Esc>", "jA<Up><Up>x<Esc>", "a<Down><Down><Up>x<Esc>", "A<C-t>x<Esc>", "A<C-d>x<Esc>", "o<C-t>x<Esc>", "o<C-d>x<Esc>", "a<C-t><C-t><C-d>x<Esc>.", "i<C-t><Esc>", "0i<C-t>x<Esc>", "jA<C-d>x<Esc>u", "A<CR><Esc>.", "oa<CR>b<Esc>.", "O<CR>x<Esc>", "o<Esc>.", "ccx<CR>y<Esc>", "cc<Esc>", "cc<CR><Esc>", "S<Esc>jp"),
    ...on("one ▮two\nthree", "yiwA <C-r>0<Esc>", "yiwo<C-r>\"<Esc>", "yyA<C-r>0x<Esc>", "yyo<C-r>0<Esc>.", "dwA<C-r>-<Esc>", "yiwcw<C-r>0<C-r>0<Esc>j.", "iab<C-r>.<Esc>", "iab<Esc>A<C-r>.<Esc>", "A<C-r>z!<Esc>", "yyi<C-r>0<Esc>u", "\"ayiwo<C-r>a <C-r>A<Esc>", "yiwi<C-r><C-r>0<Esc>", "yiwo<C-r>=<Esc><Esc>", "O<C-r>/<Esc>"),
    ...on("one two t▮hree\nfour", "ix<C-o>0y<Esc>", "ix<C-o>0y<Esc>u", "ix<C-o>dwy<Esc>", "A<C-o>0<C-o>dw<Esc>", "ix<C-o>jy<Esc>", "ix<C-o>u<Esc>", "A<C-o>bx<Esc>", "A<C-o>hx<Esc>", "A<C-o><Esc>x", "A!<C-o>2hx<Esc>.", "ia<C-o>ob<Esc>", "ia<C-o>yyb<C-o>p<Esc>", "Rab<C-o>hc<Esc>", "ia<C-o>vlxb<Esc>", "ia<C-o>:s/a/b/<CR>c<Esc>", "ia<C-o>/r<CR>x<Esc>", "ia<C-o>zz<Esc>", "ia<C-o>3", "ia<C-o>d", "A<C-o>", "A<C-o>x<Esc>", "A<C-o>D<Esc>", "3ia<C-o>hb<Esc>"),
    ...on("abc▮def\ngh", "RXY<BS><Esc>", "RXY<BS><BS><Esc>", "RXY<BS><BS><BS><Esc>", "RXYZWVU<Esc>", "RXYZWVU<BS><BS><BS><BS><Esc>", "RX<CR>Y<Esc>", "RX<CR>Y<BS><BS><Esc>", "RX<C-w><Esc>", "RXY<C-u><Esc>", "2RXY<Esc>", "3RXY<Esc>.", "RXY<Left>Z<Esc>", "RXY<Esc>u", "RXY<Esc>3.", "R<Del>X<Esc>", "R<Tab>X<Esc>", "RXY<Right>Z<Esc>.", "RX<Down>Z<Esc>"),
    ...on("ab▮c\nd", "rx", "2rx", "r<CR>", "r<Esc>", "0r<CR>", "02r<CR>", "0r<CR>.", "rx.", "0rxl.", "02rxu", "0r<Tab>", "03rx.", "0ré", "04rx", "ré.", "0r<BS>x"),
    ...on("a▮b\ncd\nef", "iX<Esc>jj.", "AX<Esc>j.j.", "AX<Esc>j.j.uu", "AX<Esc>j.j.uuu<C-r>", "ix<Esc>`^", "ix<Esc>jgiy<Esc>", "Ax<Esc>jgiy<Esc>", "ix<Esc>jgi<Esc>", "gix<Esc>", "jixyz<Esc>ddgiq<Esc>", "ox<Esc>u", "Ox<Esc>u", "jox<Esc>u", "jOx<Esc>u", "Gox<Esc>u", "Gox<Esc>u<C-r>", "3ox<Esc>u", "ggOx<Esc>u", "ix<C-c>", "ox<C-c>.", "ix<C-[>"),
    ...on("héllo ▮wörld 日本", "iñ<Esc>", "a日<Esc>.", "cwß<Esc>", "A é<BS>è<Esc>", "A<C-w>x<Esc>", "Rñañ<Esc>", "Rñañ<BS><BS><Esc>", "i語<CR>é<Esc>"),
    ...on("  a▮b", "i<lt>b><Esc>", "o\tx<Esc>", "o<C-t><C-t><C-d>x<Esc>.", "A<CR>x<Esc>>>.", "o<CR><CR>x<Esc>", "o<Esc>ix<Esc>", "o <Esc>", "o<Esc>kox<Esc>", "S<Esc>", "ddOx<CR>y<Esc>"),
  ],

  "dot-undo": () => [
    ...on("▮one two three\nfour five six\nseven eight nine", "dw.", "dw..u", "dw..uu", "dw..3u", "dw..uuu<C-r><C-r>", "x3.", "3x.", "3x2..", "dwj.", "dwj.k.", "cwX<Esc>j0.", "cwX<Esc>j0.uu", "cwX<Esc>w2.", "A!<Esc>j.j.", "A!<Esc>j.j.uu<C-r>", "ddp.", "dd..", "dd..uu", "yyp.", "yyp..uu", "yy3p.u", "ddu.", "dwu.", "dwuu", "dw<C-r>", "J.", "J.u", "J.uu", "gUwj.", "gUww.w.", "~~~..", ">>.", ">>..u", ">>j.k3.", "rXj.", "3rXj.", "sX<Esc>j.", "2sX<Esc>j.", "SX<Esc>j.", "CX<Esc>j.", "Dj.", "D.", "DjP.", "iX<Esc>j$.", "oX<Esc>j.uu", "xp", "xp.", "xpu", "dwelp", "dwep.", "dwep2.", "d2ww.", "2dw.", "2d2w.", "dwj2.", "d3wj.", "f dwj0.;", "fodtej0fo."),
    ...on("▮one two three\nfour five six\nseven eight nine", "vld.", "vldj.", "v3ldj.", "vjdu.", "vjd.", "Vd.", "Vjd.", "Vjdu.", "V>.", "Vj>.", "Vj>j.", "vlcX<Esc>j.", "vjcX<Esc>u.", "vUw.", "veUw.", "ve~w.", "v$dj.", "v$hdj.", "vewdu", "<C-v>jd.", "<C-v>jlrXw.", "<C-v>jld$.", "<C-v>jIX<Esc>w.", "<C-v>jAX<Esc>w.", "<C-v>j$AX<Esc>.", "<C-v>jcX<Esc>w.", "vlrXj.", "vjrX", "VrX.", "vjJ.", "vlyp.", "vllp", "yiwwvep.", "yiwwviwpw.", "<C-v>2jd.u", "vld3.", "Vd2.", "vlcXYZ<Esc>j0."),
    ...on("▮one two three\nfour five six", "xU", "xxxU", "xxxUU", "xxxUu", "xxxUUu", "xjxU", "xjxkU", "xjUx", "wdwdwU", "xxUxU", "U", "ddU", "ccX<Esc>U", "iabc<Esc>U", "iabc<Esc>jU", "xuU", "xxuU", "oX<Esc>U", "AX<CR>Y<Esc>U", "wxbxU", "jxU", ":s/o/0/g<CR>U", "2ddU", "yypxU", "xxU.", "rXU", "3xUj", "JU", ">>U", "jddkxU"),
    ...on("▮one two\nfour five\nseven", "xu", "wxu", "wdwu", "$xu", "$Du", "jddu", "jddggu", "2ddGu", "GddGu", "Gddggu", "ggdGu", "jccX<Esc>ggu", "wcwX<Esc>Gu", "wiX<Esc>Gu", "joX<Esc>ggu", "jOX<Esc>Gu", "ggOX<Esc>Gu", "GoX<Esc>ggu", "wyyjpggu", "wyyjPGu", "Jgu", "wJu", "wJ0u", "w>>u", "w>>Gu", "w>ju", "wj>ku", "jw>kGu", "wgUUu", "wguuGu", "w~~u", "w~~uu", "xjxGxuuu", "xjxGxuuu<C-r>", "xjxGxuuu<C-r><C-r>", "xjxGxuuu<C-r><C-r><C-r>", "ddu<C-r>", "wddu<C-r>", "jwddGpu", "wdju", "wjdku", "wdGu", "jwdggu", "wd2wu", "wd3wu", "wd4wu", "wcjX<Esc>u", "xxxuu", "xxxuu<C-r>", "xxxu<C-r><C-r>", "xxxuux<C-r>", "xxxuuxu", "u", "<C-r>", "3u"),
    ...on("▮a b c d\ne f g h\ni j k l", "ia<Left>b<Left>c<Esc>uu", "ia<CR>b<Up>c<Esc>uu", "ia<Esc>u<C-r>", "ia<CR>b<Esc>u", "ia<CR>b<Esc>Gu", "jia<CR>b<CR>c<Esc>ggu", "jia<CR>b<CR>c<Esc>ggu<C-r>", "3ia <Esc>u", "Ra<CR>b<Esc>u", "wi<BS><BS><Esc>u", "ji<BS><Esc>u", "ji<BS><BS>x<Esc>u", "j0i<BS>x<Esc>u", "j0i<BS>x<Esc>u<C-r>", "j0i<BS>x<Esc>.", "wcwx<CR>y<Esc>u.", "jddp.uu", "wdwbPuu", "wdwbP.u"),
    ...on("▮aa bb\ncc dd\nee ff\ngg hh", "ddjdd\"1P", "dddd\"1pu.u.", "dddd\"1p.", "dddddd\"1p..", "dddddd\"1p.uu", "dd\"1p5.", "dd\"2p.", "dd\"9p", "ddjdd\"1pu.u.", "dw\"-p.", "\"add\"ap.", "\"add\"ap3."),
    ...on("fn(one, ▮two)\nfn(three, four)", "cibX<Esc>j.", "cibX<Esc>j.u", "dibj.", "da(j$.", "dawj.", "ci(X<Esc>j0.", "dt)j0f,.", "dF(j$.", "di(.", "yib.", "yibx.", "ct)X<Esc>j0f,.", "dfoj0.", "dfzx.", "xdfz.", "xdf<Esc>.", "xfz.", "/f<CR>dn.", "d/f<CR>.", "d/f<CR>u.", "d/t/e<CR>.", "xn.", "gg0d%u.", "0f(d%j0f(."),
  ],

  registers: () => [
    ...all(["one ▮two three\nfour", "▮one\n  two\nthree", "a\n▮"], ["yyp", "yyP", "yy2p", "yy3P", "yygp", "yygP", "yy2gp", "yiwp", "yiwP", "yiw3p", "yiw2P", "yiwgp", "yiwgP", "yw$p", "ywjP", "yw2gp", "yy]p", "yyj]p", "yyj]P", "yyj[p", "yj$p", "yjP", "y$jp", "yj2p", "yvj$p", "yvjP", "yvj2p", "yvjgp", "yvj2gp", "yvjgP", "yvj2P", "yyu", "yypu", "yiwpu", "yvjpu", "ywp.", "yyp.u", "ylvp", "p", "P", "\"zp"]),
    ...on("▮alpha beta\ngamma delta\nepsilon", "\"ayyj\"byyG\"ap\"bp", "\"ayw\"Awj\"ap", "\"ayyj\"Ayy\"ap", "\"ayw\"Ayyp\"ap", "\"ayyj\"Ayw\"ap", "\"ayyj\"Aywp", "\"add\"Add\"ap", "\"adwj\"ap", "\"adwjp", "\"aywjp", "\"aywdwjp", "\"aywdw\"0p", "yydd\"0p", "yyjdd\"0pp", "yydd\"1p", "dd\"_ddp", "yy\"_ddp", "yy\"_dwp", "yiwwviwp", "yiwwviwpP", "yiwwviwP$p", "yiww\"_ciw<C-r>0<Esc>", "ddjdd\"2p", "dddd\"1p\"2p", "dwdd\"-p", "dwdw\"-p", "xx\"-p", "x\"1p", "d2w\"1p", "dj\"1p", "djp\"1p", "dw\"1p", "d$\"1p", "D\"1p\"-p", "\"ax\"ap", "\"aX", "3\"ayw\"ap", "\"a3yw\"ap", "2\"ayw3\"ap", "\"a\"byw\"bp", "\"ayyu\"ap", "cwX<Esc>\"-p", "cwX<Esc>p", "ccX<Esc>p", "ccX<Esc>\"1p", "C<Esc>p", "sX<Esc>p", "\"asX<Esc>\"ap", "\"acwX<Esc>\"ap", "\"_cwX<Esc>p", "yw\"_cwX<Esc>p", "\"_dwP", "\"+yyj\"+p", "\"+yw$\"+p", "\"*yyp", "\"+dd\"+P", "yiwjviwpbviwp", "\"ayiwjviw\"ap", "\"ayiwjviw\"aPp"),
    ...on("f(one, ▮two)\nend", "d%\"1p", "0f(d%\"1p", "0f(d%\"-p", "0f(y%\"0p", "0f(d%\"ap", "\"ad`aP", "d/o<CR>\"1p", "0d/two<CR>\"1p", "0d/two<CR>\"-p", "0d/two<CR>\"0p", "0d}\"1p", "0d}\"-p", "d(\"1p", "d(\"-p", "0d)\"1p", "0\"ad%\"1p", "0\"ad)\"1p", "/o<CR>0dn\"1p", "d{\"1p", "mb0d`b\"1p", "mb0d`b\"-p", "dib\"1p", "dib\"-p", "ddp\"-p", "dt)\"1p"),
    ...on("ab▮cd\nefgh\nij", "<C-v>jyp", "<C-v>jyP", "<C-v>jy$p", "<C-v>jlyGp", "<C-v>jlyG$p", "<C-v>jly2p", "<C-v>jly2P", "<C-v>jlyGP", "<C-v>jlygp", "<C-v>jly2gp", "<C-v>jlygP", "<C-v>j$yp", "<C-v>j$y0P", "<C-v>2j$y$p", "<C-v>2jyo<Esc>p", "<C-v>jlypu", "<C-v>jlyp.", "<C-v>jlyvp", "<C-v>jlyVp", "0<C-v>jlyj<C-v>jp", "<C-v>jdp", "<C-v>jdP", "<C-v>jd$p", "\"a<C-v>jy\"ap", "<C-v>j\"ay\"Ayw\"ap", "<C-v>j\"ay\"Ayy\"ap", "yyj<C-v>j\"0p", "yiwj0<C-v>jp", "yiwj0<C-v>jlp"),
    ...on("x\n  y ▮z\n    w", "yyj]p", "yyk]p", "yyk]P", "yyk]2p", "yy2]p", "yyj3]p", "yjgg]p", "yjG]P", "yiwj]p", "ddG]p", "yjk]pu", "yy]p.", "dd]P", "yipG]p", "vyj]p"),
    ...on("▮one two\nthree", "yiw:reg<CR>x", "yyVjp", "yyvep", "yiwVp", "yiwVjp", "yywvep", "yyVpp", "yyjVpp", "yiwwvPp", "yywvPp", "yiwjVPp", "yyjVPp", "wyiwjviwpP", "yiwwve\"_dP", "yiwjvp", "yiwj$vp", "yyj$vp", "yiwww$vbp", "yiwv$p", "yiwjv$p", "yyv$p", "yyjv$p", "yiwwviw3p", "yywviw2p", "yyjV2p", "wdwjP", "ywVpu", "yiwwviwpu", "yiwwviwpu.", "ylvjp"),
    ...on("aé▮日b\nc", "xp", "ylp", "x.p", "yy$p", "yhP", "ylP3p", "<C-v>jyp", "<C-v>hyP", "<C-v>ly$p"),
  ],

  visual: () => [
    ...all(["one ▮two three\nfour five\n\nsix", "▮  one two\n    three\nx", "on▮e\nab\nlonger one here"], ["vd", "vld", "v$d", "vjd", "vjy", "vjyP", "Vd", "Vjd", "Vjyp", "vwd", "ved", "vecX<Esc>", "vjcX<Esc>", "VcX<Esc>", "VjcX<Esc>", "vlsX<Esc>", "vjx", "vjD", "vD", "vC!<Esc>", "vjC!<Esc>", "vS!<Esc>", "vR!<Esc>", "vX", "vjX", "vjY", "vYp", "v>", "V>", "Vj>", "Vj2>", "V3<lt>", "vj<lt>", "v~", "ve~", "vU", "vjU", "VU", "Vu", "vju", "vJ", "vjJ", "VjJ", "V2jJ", "vjgJ", "V2jgJ", "vrX", "vjrX", "VrX", "vr<CR>", "ver<CR>", "vod", "vlod", "vlohd", "vjo", "vOx", "vG$d", "vggd", "v0d", "v^d", "v}d", "v{d", "v2ld", "v3wd", "vjVd", "Vvd", "Vjvd", "vv", "VV", "vVV", "v<Esc>", "vl<Esc>gvd", "Vj<Esc>gvd", "vjdgv", "vjygvd", "v<Space>d", "v<Del>", "viw<Esc>", "vj$", "vjg~", "vg_d", "vjIX<Esc>", "VIX<Esc>", "vjAX<Esc>", "vlAX<Esc>", "VAX<Esc>", "VjAX<Esc>", "v$y", "v$yp", "v$hyp", "v$jyp", "v$kyp", "vkd", "vhd", "vbd", "vkoy"]),
    ...all(["ab▮cd\nefgh\nijkl", "one ▮two\nab\n\nfive six", "▮x\nlong line\ny", "a日▮本b\nefghij\nab"], ["<C-v>d", "<C-v>jd", "<C-v>2jd", "<C-v>2jld", "<C-v>3jlld", "<C-v>j$d", "<C-v>2j$y", "<C-v>jIX<Esc>", "<C-v>2jIX<Esc>", "<C-v>3jIXY<Esc>", "<C-v>jAX<Esc>", "<C-v>2jAX<Esc>", "<C-v>3jAX<Esc>", "<C-v>2jlAX<Esc>", "<C-v>2j$AX<Esc>", "<C-v>3j$AX<Esc>", "<C-v>2jcX<Esc>", "<C-v>3jlcX<Esc>", "<C-v>j$cX<Esc>", "<C-v>2jC!<Esc>", "<C-v>2jrX", "<C-v>3jlrX", "<C-v>3j$rX", "<C-v>2jD", "<C-v>2jX", "<C-v>2jY", "<C-v>2jyP", "<C-v>2jU", "<C-v>2jl~", "<C-v>2j>", "<C-v>2j<lt>", "<C-v>2jo", "<C-v>2jlO", "<C-v>2jlOh", "<C-v>2jloy", "<C-v>2jlOd", "<C-v>2jho", "<C-v>2jhd", "<C-v>2jhIX<Esc>", "<C-v>2jhAX<Esc>", "<C-v>2jJ", "<C-v>2jIX<Esc>u", "<C-v>2jIX<Esc>uu", "<C-v>2jcX<Esc>u", "<C-v>2jAX<Esc>u", "<C-v>2jIX<Esc>.", "<C-v>2j<Esc>gvd", "<C-v>jvd", "<C-v>jVd", "v<C-v>jd", "<C-v><C-v>", "<C-v>jjIX<BS>Y<Esc>", "<C-v>jIX<CR>Y<Esc>", "<C-v>jI<Esc>", "<C-v>jc<Esc>", "<C-v>jA<Esc>", "<C-v>jS!<Esc>", "<C-v>jR!<Esc>", "<C-v>jsX<Esc>", "<C-v>jx", "<C-v>jIX<Left>Y<Esc>", "<C-v>j$A<C-w>X<Esc>", "<C-v>jIab<C-w>X<Esc>", "<C-v>jr<CR>", "<C-v>j3IX<Esc>", "<C-v>j2AX<Esc>", "<C-v>j$hd", "<C-v>j$jd", "<C-v>j$kd"]),
    ...on("one two\nt▮hree four\nfive", "vld1v", "vjd1v", "Vd1v", "Vd2v", "vldj2vd", "<C-v>ljd1vd", "vl<Esc>jgv", "vl<Esc>jvgv", "vlyjvlygv", "vl<Esc>jvl<Esc>gvgvd", "`<lt>", "v<Esc>`>", "vjb<Esc>`<lt>x", "vjb<Esc>`>x", "Vj<Esc>'<x", "Vk<Esc>`>x", "Vk<Esc>`<x", "vly`]x", "yiw`]x", "yj']x", "yiwP`[x", "yyp`[x", "yyp`]x", "yj`[x", "viw`<", "gv", "vlygvo", "vlxgvd", "vlxu`<x", "vj<Esc>ddgv", "vl<Esc>Ogvd", "vjy']p"),
    ...on("0 a▮ 3\n0\n0 0\nx 0\n9", "<C-a>", "<C-x>", "3<C-a>", "V<C-a>", "VG<C-a>", "ggVGg<C-a>", "ggVG2g<C-a>", "ggVGg<C-x>", "ggVG3<C-a>", "gg<C-v>G<C-a>", "gg<C-v>Gg<C-a>", "jg<C-a>", "ggVG<C-a>u", "ggVG<C-a>.", "ggVGg<C-a>.", "G<C-a>", "G9<C-a>", "G<C-a>.", "G3<C-a>.", "G3<C-a>2.", "v$<C-a>", "vjj<C-a>"),
    ...on("x▮-5 007 0x0f 0b101 -1", "<C-a>", "<C-x>", "9<C-a>", "9<C-x>", "w<C-a>", "w10<C-a>", "wl5<C-a>", "ww<C-a>", "ww<C-x>", "ww99<C-a>", "www<C-a>", "www<C-x>", "$<C-a>", "$2<C-a>", "wwf0<C-a>", "wwf0l<C-x>", "V<C-a>", "V$<C-x>", "wwve<C-a>", "wvl<C-a>", "wwwf1<C-a>"),
    ...on("a 9\nb 10\nword-3\n99 100", "f9<C-a>", "j$<C-a>", "j$<C-x>", "jw<C-a>u", "jj<C-a>", "jj<C-x>", "jj$<C-a>", "G<C-a>", "Gw<C-a>", "G$<C-a>", "G100<C-x>", "G101<C-x>", "Gx<C-a>.", "Vj<C-a>", "VGg<C-a>", "wvG$<C-a>", "x<C-a>", "99999999999<C-a>"),
  ],

  search: () => [
    ...all(["▮one two one\ntwo one\n  one Two", "one two ▮one\ntwo one\n  one Two", "one two one\ntwo one\n  one Tw▮o"], ["/one<CR>", "?one<CR>", "/one<CR>n", "/one<CR>nn", "/one<CR>N", "/one<CR>nN", "?one<CR>n", "?one<CR>N", "2/one<CR>", "/one<CR>2n", "3?one<CR>", "/two<CR>", "/Two<CR>", "/\\ctwo<CR>n", "/zzz<CR>", "/one/e<CR>", "/one/e+1<CR>n", "/one/b+1<CR>n", "/one/s-1<CR>n", "/one/+1<CR>n", "/one/-1<CR>", "/one/1<CR>", "/one/;/two<CR>", "?one?e<CR>n", "?one?b1<CR>", "/one/e<CR>n", "/one/e<CR>N", "/one/e-1<CR>n", "*", "#", "g*", "g#", "*n", "*N", "#n", "2*", "*#", "/<CR>", "/one<CR>/<CR>", "/one<CR>?<CR>", "/one<CR>//e<CR>", "/one/e<CR>/<CR>", "/one/e<CR>//<CR>", "?one<CR>/<CR>", "n", "N", "d/one<CR>", "d/two<CR>", "d?one<CR>", "d?two<CR>", "d/one/e<CR>", "c/one<CR>X<Esc>", "y/one<CR>P", "d2/one<CR>", "/one<CR>dn", "/one<CR>dN", "/one<CR>cnX<Esc>", "/one<CR>dgn", "/one<CR>dgN", "/one<CR>cgnX<Esc>.", "/one<CR>cgnX<Esc>..", "/one<CR>cgNX<Esc>.", "/one<CR>ggcgnX<Esc>n.", "*cgnX<Esc>..", "*Ndgn", "*ciwX<Esc>n.", "/one<CR>ggdgn.u", "/one<CR>gUgn.", "/one<CR>ygnP", "/one<CR>gn", "/one<CR>gnd", "/one<CR>gN", "/one<CR>vgnd", "/one<CR>vgnn", "/one<CR>gngn", "v/two<CR>d", "V/two<CR>d", "d/one/;/two<CR>", "d/one/0<CR>", "d/one/+0<CR>", "/one<Esc>", "/one<BS><BS><BS><BS>", "/onx<BS>e<CR>", "/one two<C-w>one<CR>", "/abc<C-u>one<CR>", "/one<CR>*n", "/one\\|two<CR>nn", "/zz<CR>x"]),
    ...on("foo.bar foo-bar ▮a+b a*b [x] ~y $5 ^2\n\\n end/of (it) {2}", "/a+b<CR>", "/a*b<CR>", "/a\\*b<CR>", "/[x]<CR>", "/\\[x]<CR>", "/\\~y<CR>", "/$5<CR>", "/^2<CR>", "/\\^2<CR>", "/end\\/of<CR>", "/(it)<CR>", "/\\v\\(it\\)<CR>", "/\\v(it|end)<CR>", "/{2}<CR>", "?foo.b<CR>", "?foo\\.b<CR>", "/\\V.b<CR>", "/\\Va*<CR>", "/\\Mfoo.b<CR>", "/\\\\n<CR>", "/.$<CR>", "/^.<CR>", "/^\\\\<CR>", "/[+*]b<CR>", "/[^a-z ]b<CR>", "/[]x]<CR>", "/[$^]<CR>", "/[a\\]]<CR>", "/a[+]b<CR>", "/[<CR>", "/\\d<CR>", "/\\D\\d<CR>n", "/b\\s<CR>", "/\\s\\+a<CR>", "?end/of<CR>", "?a\\?b<CR>", "?\\?<CR>"),
    ...on("▮aaa ab abab foobar foo\nBar bar_1 x2y Größe\n\nfoo bar", "/a\\+<CR>", "/a\\+<CR>n", "/a\\{2}<CR>n", "/a\\{2,3}<CR>n", "/a\\{-1,}b<CR>", "/\\(ab\\)\\+<CR>n", "/\\(ab\\)\\1<CR>", "/ab\\=<CR>nn", "/ab\\?<CR>n", "/\\vab?<CR>nn", "/\\v(ab)+<CR>n", "/\\va{2}<CR>n", "/\\v<foo><CR>", "/\\<foo\\><CR>", "/\\<foo<CR>n", "/foo\\><CR>n", "/foo\\zsbar<CR>", "/foo\\zebar<CR>", "/foo\\zsbar/e<CR>", "/\\u<CR>n", "/\\l\\u<CR>", "/\\w\\+<CR>n", "/\\W<CR>n", "/\\a\\d<CR>n", "/\\cbar<CR>nn", "/\\CBar<CR>", "/bar\\c<CR>n", "/x\\dy<CR>", "/[[:digit:]]<CR>n", "/[[:upper:]]<CR>", "/ö<CR>", "/ß.<CR>", "/gr.\\+e\\c<CR>", "/^$<CR>", "/^$<CR>n", "/$<CR>nn", "/^<CR>nn", "/^foo<CR>n", "/foo$<CR>n", "/foo\\nBar<CR>", "/foo\\n<CR>", "/foo\\_sB<CR>", "/\\nfoo<CR>", "/\\_s\\+f<CR>n", "/o\\_.*f<CR>", "/foo\\(bar\\)\\@!<CR>", "/\\(foo\\)\\@<=bar<CR>", "/foo\\&.*r<CR>", "/\\%(ab\\)\\+<CR>n", "/a\\|b<CR>nn", "/\\va|b<CR>nn", "/.*bar<CR>n", "/\\h\\w*<CR>nn", "/\\x\\x<CR>n", "/a**<CR>", "/\\v**<CR>", "/x*<CR>nn", "/.<CR>nn", "/b*<CR>nnn"),
    ...on("ta▮ble Table (stable) table_1 tabletop\nthe table.", "*", "**", "g*", "g*g*", "#", "##", "*N", "f(*", "f(g*", "f_*", "$*", "j*", "jfb*", "0*", "w*", "w#", "d*", "d#", "c*X<Esc>", "y*P", "*``", "*<C-o>", ":set ic<CR>*", ":set ic<CR>*n", ":set ic scs<CR>*n", ":set ic<CR>/TABLE<CR>n", ":set ic scs<CR>/Table<CR>n", ":set ic scs<CR>/table<CR>n", ":set ic<CR>/\\CTable<CR>n", ":set ic<CR>/[t]able<CR>", ":set noic<CR>/Table<CR>"),
    ...on("a-b +++ x▮\n+++ a-b", "*", "0*", "0l*", "0f+*", "0f *", "j0*", "jj$*", "0l#", "0f+g*", "02f *"),
    ...on("▮word one\nword two\nword three", "/word<CR>``", "/word<CR>n``", "/word<CR><C-o>", "/word<CR>n<C-o><C-o><C-i>", "/three<CR>d``", "/two<CR>v``d", "/word<CR>cgnX<Esc>..uu", "/word<CR>cwX<Esc>n.n.", "/word<CR>cwX<Esc>n.n.uuu", "/word/e<CR>aX<Esc>n.", "/wo<CR>/rd<CR>N", "/w.r<CR>//e<CR>", "/t\\w*<CR>dgn", "/t\\w*<CR>dgn.", "/zz<CR>dgn", "/o<CR>3cgnX<Esc>", "/o<CR>d2gn", "/o<CR>vlgnd", "/o<CR>vlgNd", "/^word<CR>gnd", "/$<CR>gn", "/\\n<CR>dgn"),
  ],

  ex: () => [
    ...on("▮one two one\nthree one one\nfour\none", ":s/one/1/<CR>", ":s/one/1/g<CR>", ":%s/one/1/<CR>", ":%s/one/1/g<CR>", ":%s/one/1/g<CR>u", ":2s/one/1<CR>", ":2,3s/one/1<CR>", ":2,$s/o/0/g<CR>", ":.,+1s/one/1/g<CR>", ":1,2s/one//g<CR>", ":%s/one//<CR>", ":s/zzz/1/<CR>", ":%s/zzz/1/e<CR>x", ":s/o/0/|s/n/N/<CR>", ":%s/o/0/gn<CR>", ":s/o/0/2<CR>", ":s/one/1<CR>jg&", ":s/one/1<CR>j&", ":s/one/1/g<CR>j&", ":s/one/1/g<CR>j:&&<CR>", ":s/one/1/g<CR>:%&&<CR>", ":s/one/1<CR>:2,4&<CR>", ":s/one/1<CR>u:%s<CR>", ":s/one/1<CR>j:s<CR>", ":s/one/1<CR>j:s g<CR>", ":s/one/1<CR>g&", ":s/one/1<CR>j@:", ":s/one/1<CR>j@:j@@", ":s/one/1<CR>j2@:", ":s/ONE/1/i<CR>", ":s/\\cONE/1/<CR>", ":%s/ONE/1/gi<CR>", ":s/ONE/1/I<CR>", ":%s#one#a/b#g<CR>", ":%s+one+1+<CR>", ":s,one,1,g<CR>", ":s/one/a\\/b/<CR>", ":s/one/&&/<CR>", ":s/one/\\&/<CR>", ":s/one/[\\0]/g<CR>", ":s/\\(one\\) \\(two\\)/\\2 \\1/<CR>", ":s/\\v(\\w+) (\\w+)/\\2 \\1/<CR>", ":s/one/\\u&/g<CR>", ":s/one/\\U&/g<CR>", ":s/two/\\Ux\\Ey/<CR>", ":s/two/\\U&\\Ex/<CR>", ":s/two/\\uab\\LCD\\eEF/<CR>", ":s/two/\\lAB/<CR>", ":s/two/\\u\\LABC/<CR>", ":s/ /\\r/<CR>", ":s/ /\\r/g<CR>", ":s/ /\\r/g<CR>u", ":%s/ /\\r/g<CR>", ":%s/ /\\r/<CR>x", ":s/ /\\n/<CR>", ":s/ /\\t/<CR>", ":%s/\\n//<CR>", ":%s/\\n/,/<CR>", ":%s/e\\n/-/<CR>", ":1s/\\n/ /<CR>", ":%s/$/;/<CR>", ":%s/^/# /<CR>", ":%s/^/# /<CR>u", ":%s/.*/<lt>&>/<CR>", ":%s/\\s.*//<CR>", ":%s/\\w\\+/x/g<CR>", ":%s/o*/-/g<CR>", ":%s/x*/-/g<CR>", ":%s/\\<lt>one\\>/1/g<CR>", ":%s/\\<lt>/_/g<CR>", ":%s/one$/1/<CR>", ":%s/^one/1/<CR>", "/one<CR>:s//1/<CR>", ":s/one/1<CR>j:s//2/<CR>", ":s/one/1<CR>j:s/one/~x/<CR>", ":s/one/1<CR>/~<CR>", ":s/two/2/<CR>n", ":s/one/1/ 2<CR>", ":%s/one/1/g 2<CR>", ":2s/one/1/g|3d<CR>", ":s/one/a|b/<CR>", ":s/one\\|two/x/g<CR>", ":s/o\\zsn/N/g<CR>", ":s/n\\zee/N/g<CR>", ":s/one/1\\<lt>CR>", ":s/one<CR>", ":s/one/<CR>", ":s one<CR>", ":%s/e/E/g<CR>``", ":3<CR>:s/o/0/<CR>", ":%s/o/0/g<CR>G:s/r/R/<CR>uu", ":g/one/s//1/<CR>", ":g/one/s//1/g<CR>u"),
    ...on("▮one two one\nthree one one\nfour\none", ":g/one/d<CR>", ":v/one/d<CR>", ":g!/one/d<CR>", ":g/one/d<CR>u", ":g/one/norm A;<CR>", ":g/one/norm A;<CR>u", ":g/one/norm xx<CR>.", ":g/one/m0<CR>", ":g/^/m0<CR>", ":g/one/t.<CR>", ":g/one/t$<CR>", ":g/one/s/o/0/g<CR>", ":g/one/j<CR>", ":g/zzz/d<CR>", ":v/o/d<CR>", ":2,3g/one/d<CR>", ":g/o/d|d<CR>", ":g/four/-1d<CR>", ":g/three/+1d<CR>", ":g/one/.,+1d<CR>", ":g/one/norm dwP<CR>", ":g/one/y A<CR>", ":g/one/y A<CR>G\"ap", ":g/two/norm @a<CR>", ":g/one/norm fnrX<CR>", ":g/one/norm! 0x<CR>", ":g/one/>|s/o/0/<CR>", ":g/one<CR>", ":g//d<CR>", "/one<CR>:g//d<CR>", ":g#one#d<CR>", ":g/one/>><CR>", "yy:g/one/pu<CR>", ":g/one/norm ox<CR>", ":g/one/norm Ox<CR>", ":g/one/norm dd<CR>", ":g/one/norm jdd<CR>", ":g/three/norm cwX<CR>u", ":g/./norm Ax<CR>``"),
    ...on("▮one two\nthree\n  four\nfive\nsix", ":2<CR>", ":$<CR>", ":9<CR>", ":0<CR>", ":3<CR>", ":+2<CR>", ":+<CR>", ":++<CR>", ":2+1<CR>", ":$-1<CR>", ":2,4<CR>", ":2<CR>``", ":/four<CR>", ":/f/+1<CR>", ":?x?<CR>", ":2;/f/d<CR>", ":/f/d<CR>", ":/th/,/fi/d<CR>", ":2;+1d<CR>", ":2,+1d<CR>", ":2d<CR>", ":2,3d<CR>", ":2,3d a<CR>\"aP", ":2d a|4d A<CR>\"ap", ":d2<CR>", ":2d 2<CR>", ":d<CR>.", ":2d<CR>p", ":2,4d<CR>u", ":2,9d<CR>", ":9d<CR>", ":%d<CR>", ":%d<CR>u", ":2y<CR>p", ":2,3y<CR>P", ":y a<CR>j\"ap", ":y<CR>:3pu<CR>", ":y<CR>:0pu<CR>", ":y<CR>:pu!<CR>", ":2y<CR>:$pu<CR>", ":2y b<CR>:pu b<CR>", ":pu a<CR>", ":2m0<CR>", ":2m$<CR>", ":2m3<CR>", ":2,3m$<CR>", ":m+1<CR>", ":m-2<CR>", ":2m-2<CR>", ":2,3m2<CR>", ":2,4m3<CR>", ":2m2<CR>", ":2m1<CR>", ":2m0<CR>u", ":2,3m0<CR>u", ":3m1<CR>``", ":2m9<CR>", ":m<CR>", ":2t0<CR>", ":2t$<CR>", ":t.<CR>", ":2,3t.<CR>", ":2,3t0<CR>u", ":2co3<CR>", ":2,3copy$<CR>", ":%t$<CR>", ":2,3t2<CR>", ":j<CR>", ":2,4j<CR>", ":j!<CR>", ":2,4j!<CR>", ":j3<CR>", ":2,3j<CR>u", ":%j<CR>", ":$j<CR>", ":><CR>", ":2><CR>", ":2,3>><CR>", ":%><CR>", ":%><CR>u", ":3<lt><CR>", ":%<lt><lt><CR>", ":> 2<CR>", ":2,3><CR>.", ":norm x<CR>", ":2,3norm x<CR>", ":%norm A;<CR>", ":%norm A;<CR>u", ":%norm A;<CR>.", ":%norm Ix <CR>j.", ":2norm dd<CR>", ":%norm! 0D<CR>", ":%norm jx<CR>", ":%norm f x<CR>", ":%norm 2x<CR>", ":%norm ciwX<CR>", ":%norm vey$p<CR>", ":norm 5l<CR>x", ":%norm @q<CR>", ":2norm oX<CR>", ":k a<CR>jj'ax", ":ka<CR>j`ax", ":2k b<CR>'bx", ":mark c<CR>jj'cx"),
    ...on("▮one two\nthree\n  four\nfive\nsix", "Vjd", "Vj:d<CR>", "Vj:s/e/E/<CR>", "Vj:s/e/E/g<CR>", "Vj:norm A;<CR>", "vj:norm A;<CR>", "vjj:s/$/;/<CR>", "Vj:m$<CR>", "Vj:t$<CR>", "Vj:><CR>", "Vj:><CR>gv", "Vj:j<CR>", "jVj:sort<CR>", "Vj:g/e/d<CR>", "Vj<Esc>:'<,'>d<CR>", "Vj:<Esc>gv", "Vj:<BS><BS><BS><BS><BS><BS>x", "V:s/o/0/<CR>j:'<,'>s/o/0/<CR>", "majj:'a,.d<CR>", "majj:'a,.s/$/!/<CR>", "jmajj:'ad<CR>", ":'zd<CR>", "3:d<CR>", "3:s/$/!/<CR>", "9:d<CR>", "2:norm A!<CR>", "jj2:<CR>", "Vjj:<CR>", ":2;3<CR>", "j:.-1,.d<CR>", ":-1d<CR>", "G:+1d<CR>", ":,3d<CR>", ":2,<CR>", ":%<CR>", ":,<CR>", ":<CR>", ":zork<CR>", ":2zork<CR>", ":foo bar<CR>x", ":set sw=4<CR>>>", ":set sw=4<CR>j>>.<lt><lt>", ":set shiftwidth=3<CR>:><CR>", ":set nosuch<CR>", ":noh<CR>x", ":reg<CR>x", ":marks<CR>x", ":u<CR>", "xx:u<CR>", "xxu:red<CR>", "x:undo<CR>:redo<CR>", ":s/one/1/<CR>:s/two/2/<CR>@:", ":2d<CR>@:", ":2d<CR>@:@@", ":d<CR>2@:", "@:", ":2<CR>@:", ":  2d<CR>", ":2 d<CR>", "::2d<CR>", ":\"note<CR>", ":2d \"note<CR>", ":2,3 s/e/E/<CR>", ":2|d<CR>", ":2|norm x|x<CR>", ":s/o/0/ | s/t/T/<CR>", ":.d|.d<CR>", ":delete<CR>", ":del<CR>", ":move 2<CR>", ":normal x<CR>", ":substitute/one/1/<CR>", ":global/e/d<CR>", ":vglobal/e/d<CR>", ":yank<CR>p", ":join<CR>", ":nohlsearch<CR>", ":1,2normal x<CR>"),
    ...on("▮pear 10\napple 9\nfig 100\nApple 2\n\napple 9\nkiwi -3", ":sort<CR>", ":sort!<CR>", ":sort u<CR>", ":sort n<CR>", ":sort n!<CR>", ":sort! n<CR>", ":sort i<CR>", ":sort iu<CR>", ":sort nu<CR>", ":2,4sort<CR>", ":sort<CR>u", ":sort u<CR>u", ":sort /\\w\\+ /<CR>", ":sort /\\d\\+/ r<CR>", ":sort n /\\w /<CR>", ":sort /e/<CR>", ":sort! u<CR>", ":sort<CR>``x", "G:sort<CR>x", ":%sort<CR>", ":1,3sort!<CR>", ":sort x n<CR>", ":2sort<CR>", "jVjj:sort<CR>", "jVjj:sort n<CR>", ":sor<CR>"),
  ],

  macros: () => [
    ...on("▮1 one\n2 two\n3 three\n4 four", "qaxjq@a", "qaxjq2@a", "qaxjq9@a", "qaA;<Esc>jq3@a", "qaA;<Esc>jq9@a", "qaA;<Esc>jq9@au", "qaA;<Esc>jq9@auu", "qaA;<Esc>jq9@auu<C-r>", "qaA;<Esc>jq@a@@", "qaA;<Esc>jq@a2@@", "qaA;<Esc>jq@a.", "qayypq@a", "qaddq@au", "qadwjq9@a", "qadwf jq@a", "qa0f xjq9@a", "qaciwX<Esc>jq@a", "qaciwX<Esc>jq@a@@u", "qa0<C-a>jq9@a", "qayyp<C-a>q5@a", "qayyp<C-a>q5@au", "qafzxq@a", "qaxfzxq@a", "qaxfzxq3@a", "qaxjqqAxq@a", "qaxqqAjq3@a", "qaxjq\"ap", "qaxq:norm @a<CR>", "qaA;<Esc>q:2,4norm @a<CR>", "qaA;<Esc>q:%norm @a<CR>u", "qa0fexq:%norm @a<CR>", "qaxjq:g/o/norm @a<CR>", "qaxqqbq@b", "qa@bq", "@a", "@z", "@@", "qaxq2@aj@@", "qaq@a", "qaqqaxj@aq@a", "qaqqaxj@aq@au", "qaqqaA!<Esc>j@aq@a", "qaqqa0f x@aq@a", "qaqqbqqbxj@bq@b", "qaxjqqb@a@aq@b", "qaxjqqb@a@aq@bu", "qaix<Esc>jq@a", "qaix<Left>y<Esc>jq@a", "qaix<Left>y<Esc>jq@au", "qa:s/ /_/<CR>jq9@a", "qa/o<CR>xq9@a", "qa/e<CR>rEq3@a", "qaxq3@a.", "qaxq3@a2.", "qa3xq@a.", "qavlUjq9@a", "qaVyPjq@a", "qaI# <Esc>jqqbq", "\"ayyj@a", "o3x<Esc>\"addj@a", "oiab<Esc>0\"ay$j@a", "odd<Esc>\"addgg@a", "odd<Esc>0\"ay$gg@a", "qa<Esc>q", "qaiab<BS>c<Esc>q", "qaix<CR>y<Esc>q", "qa2dq", "qadq@aw", "qafq@a xq", "qa\"q", "qaq", "qa", "qax", "qaxq@A", "qaxqx@ax", "qAxq", "qAxqqAjq", "q1xjq@1", "qZxq", "q\"xq", "qaylp<Esc>jq2@a", "qaxjq:%norm @a<CR>", "qaddjp0q@a", "qa.q", "xqa.jq@a", "qa\"byiwjq@a", "qayiwA <C-r>\"<Esc>jq9@a", "qaA <C-r>0<Esc>jq@a", "qacwx<Esc>uq@a", "qaxuq@a", "qaxxuq@au"),
  ],

  travel: () => [
    ...all([tall(60, 1), tall(60, 30), tall(60, 60), tall(12, 5)], ["<C-d>", "<C-u>", "<C-f>", "<C-b>", "<C-d><C-d>", "<C-d><C-u>", "<C-f><C-f>", "<C-f><C-b>", "<C-f><C-f><C-f><C-f>", "<C-b><C-b>", "2<C-f>", "2<C-b>", "<C-e>", "<C-y>", "3<C-e>", "3<C-y>", "zz", "zt", "zb", "z.", "z<CR>", "z-", "20zz", "20zt", "20zb", "H", "M", "L", "3H", "3L", "99H", "99L", "zzH", "zzL", "ztL", "zbH", "GH", "GM", "GL", "ggL", "GggM", "20j", "19j", "25j", "40j", "20k", "45G", "45Gzt<C-y>", "50Gzb<C-e>", "<C-d>zt<C-u>", "jjj<C-e><C-e><C-e><C-e>", "10j<C-y>", "dL", "dH", "yM", "ztdL", "zzdH", "G<C-u>", "G<C-b>", "G<C-e>", "Gzt", "Gzt<C-u>", "Gzt<C-y>", "GztH", "GztL", "$<C-d>", "$<C-d>j", "w<C-f>", "w<C-e>", "wzt", "w20zt", "wH", "dG", "25Gdgg", "10ddG", "o<Esc>o<Esc>", "v<C-d>d", "V<C-f>d", "d<C-d>"]),
    ...all([tall(60, 1), tall(60, 30)], ["5<C-d>", "5<C-d><C-d>", "3<C-u>", "99<C-d>", "5<C-d>G<C-u>", ":40<CR>", ":10<CR>", "/line 45<CR>", "/line 9<CR>", "?line 9<CR>", ":%d<CR>u", "30dd", "50Gu"]),
    ...on("▮one two\n  three four\nfive\n\nsix seven", "wmajj`a", "wmajj'a", "wmajjx`ax", "jwmaggd`a", "jwmaggd'a", "jwmaGy`aP", "wmaGd'a", "wmaGc'aX<Esc>", "ma`a", "`z", "'z", "d`z", "wmajddk`a", "jwmaddu`a", "jwmakdd`a", "jwmakyyp`a", "jwmaggO<Esc>`a", "jwmaJ`a", "jwmakJ`a", "wmaIab<Esc>`a", "jmaggVjd`a", "jwmaggv`ad", "jwmak:m$<CR>`a", "jma:m$<CR>`a", "jwma:%s/e/E/<CR>`a", "mz2jd'z", "maGmb`a`b``x"),
    ...on("▮one two\n  three four\nfive\n\nsix seven", "G``", "G''", "G````", "wG``", "wG''", "jwG``", "3GG``", "3GG<C-o>", "3GG<C-o><C-o>", "3GG<C-o><C-o><C-i>", "3GG<C-o><C-o><C-i><C-i>", "3GG2<C-o>", "3GG9<C-o>", "<C-o>", "<C-i>", "3GG<C-i>", "G<C-o>", "wG<C-o>", "G<C-o><C-i>", "}}``", "}<C-o>", "%<C-o>", "/f<CR>n<C-o><C-o>", "/six<CR><C-o>dd<C-i>", "3Gdd<C-o>", "3GGgg3G<C-o><C-o><C-o>", "3GG:2d<CR><C-o>", "L``", "M``", "H``", ")``", "jj``", "Gdd``", "G``d``", "wGy``P", "3G2GG<C-o><C-o><C-o><C-o><C-i>", "*``", ":3<CR><C-o>", "`a<C-o>", "Gma``'a<C-o>", "`[", "`]", "`.", "x`.", "wxG`.", "wxG'.", "wdwG`.", "wihey<Esc>G`.", "wihey<Esc>G`^", "wihey<Esc>G`[", "wihey<Esc>G`]", "oab<CR>cd<Esc>gg`[", "oab<CR>cd<Esc>gg`]", "jddgg`.", "ypG`[", "yjGp`]", "yjGp`[", "yjGP`]", "Vjy`>", "Vjy`<lt>", "J`[", "J`]", ">j`[", ">j`]", "dw`[", "dw`]"),
    ...on("▮one two\n  three four\nfive\n\nsix seven", "g;", "g,", "xg;", "wxGg;", "wxGxg;g;", "wxGxg;g;g,", "wxGxggxg;", "wxGxggxg;g;g;", "wxGxggx2g;", "wxGxggx9g;", "wxGx9g;", "wxGxg;g;g;g,g,g,", "wxjddGg;", "wxGg;xg;", "wxuGg;", "ix<Esc>GAy<Esc>g;g;", "GxGogg<Esc>ggg;", "xjxjxG g;g;g;", "Gxggddg;", "wxwxwxGg;g;", "wxGgi", "wiab<Esc>Ggicd<Esc>", "wiab<Esc>Ggicd<Esc>gi", "wiab<Esc>jjddGgi", "wiab<Esc>ggOx<Esc>jddGgi", "A!<Esc>Ggi?<Esc>", "A!<Esc>Ggi?<Esc>.", "wcwX<Esc>Ggi"),
  ],

  shape: () => [
    ...on("  one\n    tw▮o\n\n  three", ">>", "<<", ">>u", ">j", ">k", ">2j", ">G", "<G", ">ip", ">ap", "Vj>", "Vj>.", "Vj3>", "vj<lt>", "<gg", "<<<<<<", "3<lt><lt>", ">>``", "x>>", "$>>", "0>>", "0<<", ">>.u", "2>>..", ">>j.", "jj>>", "gg>G", "gg>2j"),
    ...on("one  \n  tw▮o\n\n)three\n  )four \n\tfive", "J", "kJ", "k3J", "k9J", "k5J", "kgJ", "k3gJ", "jJ", "jjJ", "jJJ", "jjjJ", "GJ", "G2J", "2J", "J.", "J3.", "JJu", "Vj$J", "VjjJ", "Vjjjj<lt>", "ggVGJ", "ggVGgJ", "J`[", "kJx", "k3Jx", "k3Ji.<Esc>", "kJi.<Esc>", "jJi.<Esc>", "gJx"),
    ...on("one tw▮o Three\nfour", "~", "~~~~~~~~~", "g~iw", "gUiw", "gUiw.", "gUiww.", "guG", "gUj", "gUk", "gU$.", "gUaw", "g~aw", "gUb", "gU0", "gUw", "gUU", "gUgU", "2gUU", "gUUu", "gUU``", "vbU", "vb~", "Vgu", "VgU", "Vg~", "g~~j.", "gUiwj.", "gUfe", "gUtr", "gU;", "3g~~", "gufT", "gU<Esc>x"),
    ...on("x = 9▮9;\ny = -1\nz9z10", "<C-a>", "<C-x>", "2<C-a>", "<C-a>.", "0<C-a>", "05<C-a>u", "$<C-a>", "j<C-a>", "j0<C-a>", "j0<C-x>", "j2<C-a>", "j2<C-a>.", "G0<C-a>", "G$<C-a>", "Gl<C-a>", "Gll<C-a>", "<C-a>j.", "5<C-a>j.", "0f=<C-a>", "0<C-x>x", "00<C-a>", "100<C-x>"),
    ...on("- a\n- ▮b\n- c\n\nd", "yyP.", "I  <Esc>j.", "0rxj.", "0r*j0.k", "Vk>gv>", "ggVjj>", "vip>", "vip>.", "vipJ", "vipJu", "vip:s/-/*/<CR>", "vip<C-v>d", "vip<C-v>", "vipoI", "vipo", "ddkP", "ddp", "ddkPu", "ddkPuu", ":m-2<CR>", ":m+1<CR>", ">ipu", "gUip.", "vipU", "vip$", "vapd", "yipGp", "yapGp", "dipP", "dapP"),
  ],
  // Commands that wait for one more key, and typing without an Esc.
  endings: () => [
    ...on("one ▮two, three. x", "f,", "t.", "fz", "F", "f", "dt)", "dt.", "df-.", "df,", "d", "di", "2d3", "Vrx", "rx", "r", "vf,", "vi", "g", "gU", "gUi", "z", '"', '"a', "m", "q", "@", "ix", "ix ", "Ax<BS>", "cwx", "ox", "Rxy", "i<C-o>", ":s/o", "/thr", "v/thr", "c/thr<CR>x"),
  ],
  // What random keys (scripts/vim-fuzz.mjs) showed to be easy to get wrong.
  traps: () => [
    ...on("a b▮  \nc", "dw", "cwx<Esc>", "J", "J`.", "3J", "jJ", "j3Jg;"),
    ...on("▮a\t\nb", "J", "Ju"),
    ...on("ab▮c\nabc\nabcdef", "v$vj", "V$Vj", "v$<Esc>j", "vlvjj", "da2jj", "vi2jj", ":s/b/x/<CR>u", ":s/b/x<CR>j&j.", ":s/b/x<CR>g&.", "vD:1<CR>gv", "V3Ax<Down>", "vA1<Esc>j.", "v$~j.", "vgI", 'v"<Esc>', "vg<Esc>", "ygI", "3J", "2)", "V\"_p", 'v"_p', "y/$<CR>", "4ix<Up>", '"a<Del>x', '"zyl"zpu', "3ix<C-o>", "yl:2,3g/a/norm P<CR>"),
    ...on("▮3\n10\n-2\nx\n3\n", ":sort<CR>", ":sort n<CR>", ":sort! n<CR>", ":sort nu<CR>", ":sort<CR>u", "x:sort !<CR>u", "x:sort z<CR>u", ":g/^/sor<CR>", ":g!/3/d|sor<CR>", ":g!/x/d|m0<CR>", ":g/^/m0<CR>", ":m0u<CR>", ":t0u<CR>", ":1/3/d<CR>", ":0;/3/d<CR>", ":3;+1d<CR>", ":2d|u<CR>", ":j|d<CR>", ":co$<CR>u", "Gddu<C-r>", "ddpudd", "yy2P`]", "yy2pu<C-r>`]", "yyVpu']", "yjVkpu']", "uu''"),
    ...on("▮one\n\ntwo\n\n\nx\ny\n", "Vip", "Vap", "V2ip", "V2ap", "Vapap", "vap", "yjPVap", "2)", "4)", "9)", "d2)", "jvip"),
    ...on("{▮\n  a\n  }", "di{", "vi{", "ci{x<Esc>", "ya{"),
    ...on("f(▮) g[ ] \"\" x", "di(", "vi(", "ci(a<Esc>", "yi(", 'f"di"', 'f"ci"a<Esc>', "f[di["),
    ...on("a \"b c\" d \"e▮\" f", 'vhhi"', 'vhha"', 'vhhhhhi"', 'vi"', 'da"', '2di"'),
    ...on("a << b <i>x▮</i> >>", "vat", "vit", "dit", "cat-<Esc>"),
    ...on("<<b▮>b>t</b>", "vat", "dat"),
    ...on("ab c▮", "dvis", "dvas", "dVas", "dvaw", "das"),
    ...on("2\na\n▮  x\n    y", "gg0vjyG0]P", "ggvjyG0[p", "gg0vjyG2]p", "ggyjG]p", "ggyjG2]P"),
    ...on("▮\n1. ", "ylEP`]", "ylEp`["),
    ...on("1. ▮", "ddPXU", "ddpXU", "ddPu", "ddPuu"),
    ...on("ab▮cd\nabcd\nabcd", "<C-v>jIx<Esc>`]", "<C-v>jAx<Esc>U", "<C-v>jcx<Esc>.", "<C-v>j$Ax<Esc>u", "<C-v>jr-j.", '<C-v>jyvlly"Avjy"ap', "yl<C-v>jjp", "<C-v>jd`]", "<C-v>j~", "ggVG g<C-a>", "vip>gv<lt>"),
    ...on("  ▮  ", "2O<C-o>", "Ox<Esc>", "O<Esc>j", "cc<Esc>", "S<BS>x<Esc>", "c<Space> <C-r>-<BS>", "a  <BS>"),
    ...on("ab▮cd efgh", "qa<Esc>xqi<C-r>a", "qalxq2@a", "qaf q3@a", "qagI\"<Esc>q@a", "qa<Esc>xqi<C-r><C-r>a<Esc>"),
    ...on("\"No.\" ▮Yes) go.\n\"Oh.\" x", ")", "2)", "(", "das", "vas", "vasas", "yis"),
    ...on("abcdef\nab▮c", "$i<Up>x<Esc>", "5|i<Up>x<Esc>", "$R<Up>x<Esc>", "$3ix<Up>y<Esc>", "$a<Up>x<Esc>", "$<Up>", "$i<Esc>k"),
    ...on("x1\nx2\n  ▮abc\nabc\nx5\nx6\nx7", "Gkkkkdd<C-o>", "G3Gdd<C-o>", "G3GddG<C-o><C-o>", "0d/x5<CR>G<C-o><C-o>", "xddg;g;", "xGxkkkk2ddg;g;", "Gd3Gyyp<C-o>", "Gd3G<C-o>", "Gd3G$<C-o>", ":1m5<CR>`.", ":1m5<CR>g;", ":5m1<CR>`.", ":2,3m6<CR>`.", "xJJ``g;g;", "xJg;g;", "majdd`a", "jmakdd`a", "majVkd`a", "vjd`<lt>", "vj<Esc>jddgv", "vj<Esc>kddgv", "vj<Esc>O<Esc>gv", "Vj:m0<CR>gv", "Gyypma:1m$<CR>`a"),
    ...on("  \na\n▮);x", ":%<lt><CR>", ":1,2<lt><CR>", ":%><CR>", ":1<lt><CR>", ":2,3><CR>"),
    ...on("▮ab\ncd\nef", "<C-v>jr<CR>gv", "jmajmbgg<C-v>jr<CR>`a", "jmajmbgg<C-v>jr<CR>`b", "x3J", "Gx3Jg;", "Gdd3Jdd"),
    ...on("▮", "dd3Jdd", "2|i", "dd", "ddix<Esc>u"),
    ...on("o▮ o\nso o\ns o", ":s/o/x/<CR>/s<CR>&", ":s/o/x/<CR>/s<CR>&n", ":s/o/x/<CR>/s<CR>j:s<CR>n", ":s/o/x/<CR>/s<CR>g&n", ":s/o/x/<CR>/s<CR>:&&<CR>n", ":s/o/x/<CR>/s<CR>:s//y/<CR>n", ":s/o/x/<CR>/q<CR>&n", ":s/o/x/<CR>n"),
    ...on("    x\nabcd▮e", ":t0<CR>:u<CR>", "x:u<CR>k", "$x0:u<CR>k", '"ayw"Ayy"ap', "O<Esc>\"ayw\"Ayyp"),
    ...on(tall(60, 1), "Gd3G", "Gd26Gk", "Gztd20G", "55Gdgg", "30Gztd9k", "50G", "40G", "3P", "45Gzt3k", "20jj", "G15k", "5<C-d><C-u>", "59GL", "25GM"),
    ...on(tall(28, 1), "26G", "<C-f>dgg", "<C-f><C-b>", "GztdgG", "21Gzb<C-d>"),
    // The window follows a command that opens the typing, before the first letter.
    ...on(tall(60, 1), "20Go", "20Go<Esc>", "20Gox", "Go", "GO", "Gcgg", "30Gztck", "30GztO", "20Gjo", "40Gzbo", "Gztc3k", "20Gccone<CR>", "20Gqaoq"),
    ...on("▮\n", "Lztc-"),
  ],
};

/** The parts of an answer worth keeping, and of the registers only those that this case filled. */
function golden([text, keys], a) {
  const registers = Object.fromEntries(Object.entries(a.registers).map(([name, [t, type]]) => [name, [t, type]]));
  return {
    text,
    keys,
    lines: a.lines,
    ...(a.pending ? { pending: true } : { cursor: a.cursor, mode: a.mode, want: a.want, top: a.top }),
    ...(["v", "V", "\u0016"].includes(a.mode) ? { anchor: a.anchor } : {}),
    registers,
    ...(a.search ? { search: a.search } : {}),
    ...(a.error ? { error: a.error } : {}),
  };
}

/**
 * Typed in front of each case, on a line shorter than the window, or the text would scroll:
 * - Vim waits a second or more when "-- INSERT --" or "-- VISUAL --" would hide an error message. This is its own switch for tests.
 * - 5 Ctrl-d sets how far Ctrl-d goes from then on, also in the next case of the same Vim. 0 is half a window again.
 */
const HASTE = ":let v:testing=1|se scr=0|call test_override('ui_delay',1)<CR>";

/**
 * Vim's answers, without its waiting. A case that repeats the last ":" line is asked as it is.
 * "<Esc>]" begins a message from the terminal, whose end Vim would wait for, so a Ctrl-g that changes nothing goes between.
 */
const calm = (keys) => (/@:|<C-r>:/.test(keys) ? "" : HASTE) + (keys.includes("q") ? keys : keys.replaceAll("<Esc>]", "<Esc><C-g>]"));
export const askVim = (cases, options) => judge(cases.map((c) => ({ ...c, keys: calm(c.keys) })), options);

async function build(wanted) {
  const vim = vimVersion();
  if (!vim) {
    console.error("No Vim here. The golden files stay as they are.");
    process.exit(1);
  }
  mkdirSync(FOLDER, { recursive: true });
  const FOUND = `${FOLDER}found.json`;
  if (existsSync(FOUND)) THEMES.found = () => JSON.parse(readFileSync(FOUND, "utf8")).cases.map((c) => [c.text, c.keys]);

  let total = 0;
  for (const [theme, make] of Object.entries(THEMES)) {
    if (wanted.length > 0 && !wanted.includes(theme)) continue;
    const seen = new Set();
    const cases = make().filter(([text, keys]) => !seen.has(`${text}\0${keys}`) && seen.add(`${text}\0${keys}`));
    const answers = await askVim(cases.map(([text, keys]) => ({ text, keys })));
    const rows = [];
    cases.forEach((c, i) => {
      const a = answers[i];
      if (a.skipped || a.missing) console.log(`  ${theme}: ${a.skipped ? "not judged" : "no answer"}: ${JSON.stringify(c[0])} ${c[1]}`);
      else rows.push(golden(c, a));
    });
    total += rows.length;
    writeFileSync(`${FOLDER}${theme}.json`, `{\n"vim": ${JSON.stringify(vim)},\n"cases": [\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n}\n`);
    console.log(`${theme}: ${rows.length} cases`);
  }
  console.log(`${total} cases, judged by ${vim}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build(process.argv.slice(2));
