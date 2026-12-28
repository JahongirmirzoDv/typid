import { describe, expect, it } from "vitest";
import { capsOf, describeCaps, keyLabel, keyName } from "./caps";

/** The caps as one text: typed text stands in brackets. */
const show = (keys: string, from?: Parameters<typeof capsOf>[1]) =>
  capsOf(keys, from)
    .map((c) => (c.kind === "key" ? c.label : `[${c.label}]`))
    .join(" ");

describe("keyLabel", () => {
  it("writes what stands on the key", () => {
    expect(["<Esc>", "<CR>", "<BS>", "<C-r>", " ", "<Left>", "d", "$", "<"].map(keyLabel)).toEqual(
      ["Esc", "Enter", "Backspace", "Ctrl R", "Space", "←", "d", "$", "<"],
    );
  });
});

describe("keyName", () => {
  it("says a key aloud", () => {
    expect(["d", "D", "$", "\"", ".", "<C-d>", "<Left>", "é"].map(keyName)).toEqual(
      ["d", "capital D", "dollar", "double quote", "dot", "Ctrl d", "left arrow", "é"],
    );
  });
});

describe("capsOf", () => {
  it("makes one wide cap of typed text", () => {
    expect(show("ciwFriday<Esc>")).toBe("c i w [Friday] Esc");
    expect(show("ione two<Esc>")).toBe("i [one two] Esc");
    expect(show("A;<Esc>j.")).toBe("A [;] Esc j .");
    expect(show("onew<CR>line<Esc>")).toBe("o [new] Enter [line] Esc");
    expect(show("ct,red<Esc>")).toBe("c t , [red] Esc");
    expect(show("ci\"bye<Esc>")).toBe("c i \" [bye] Esc");
  });

  it("knows a command from text", () => {
    expect(show("dw")).toBe("d w");
    expect(show("d3w2x")).toBe("d 3 w 2 x");
    expect(show("fir.")).toBe("f i r .");
    expect(show("rarb")).toBe("r a r b");
    expect(show("\"ayiw\"aP")).toBe("\" a y i w \" a P");
    expect(show("dap")).toBe("d a p");
    expect(show("gUiwgi!<Esc>")).toBe("g U i w g i [!] Esc");
    expect(show("maGc`ax<Esc>")).toBe("m a G c ` a [x] Esc");
    expect(show("ccnew<Esc>")).toBe("c c [new] Esc");
    expect(show("c2wnew<Esc>")).toBe("c 2 w [new] Esc");
    expect(show("c<Esc>w")).toBe("c Esc w");
  });

  it("follows a selection", () => {
    expect(show("viwd")).toBe("v i w d");
    expect(show("viwcnew<Esc>")).toBe("v i w c [new] Esc");
    expect(show("vjoIx")).toBe("v j o I [x]");
    expect(show("<C-v>jjI# <Esc>")).toBe("Ctrl V j j I [# ] Esc");
    expect(show("<C-v>j$A;<Esc>")).toBe("Ctrl V j $ A [;] Esc");
    // After V and y the A is typed in Normal mode again.
    expect(show("VyA!<Esc>")).toBe("V y A [!] Esc");
    expect(show("vviwx")).toBe("v v i [wx]");
  });

  it("keeps a : / ? line together", () => {
    expect(show(":%s/red/blue/g<CR>")).toBe("[:%s/red/blue/g] Enter");
    expect(show("/the<CR>n")).toBe("[/the] Enter n");
    expect(show("c/end<CR>new<Esc>")).toBe("c [/end] Enter [new] Esc");
    expect(show("V:s/a/b/<CR>x")).toBe("V [:s/a/b/] Enter x");
    expect(show(":")).toBe(":");
  });

  it("follows a recording", () => {
    expect(show("qaA;<Esc>jq3@a")).toBe("q a A [;] Esc j q 3 @ a");
    expect(show("@@qq0xq")).toBe("@ @ q q 0 x q");
  });

  it("shows special keys while typing", () => {
    expect(show("ione tow<C-w>two<Esc>")).toBe("i [one tow] Ctrl W [two] Esc");
    expect(show("i<C-r>ab<Esc>")).toBe("i Ctrl R a [b] Esc");
    expect(show("iab<C-o>ixy<Esc>")).toBe("i [ab] Ctrl O i [xy] Esc");
    expect(show("iab<C-o>0xy<Esc>")).toBe("i [ab] Ctrl O 0 [xy] Esc");
  });

  it("writes a lone space as a word", () => {
    expect(show("i <Esc>")).toBe("i Space Esc");
  });

  it("can start in the middle of typing", () => {
    expect(show("hello<Esc>", "insert")).toBe("[hello] Esc");
    expect(show("d", "visual")).toBe("d");
    expect(show("iwd", "visual")).toBe("i w d");
    expect(show("q!<CR>", "command")).toBe("[q!] Enter");
  });

  it("says where each cap begins and ends", () => {
    expect(capsOf("cwabc<Esc>").map((c) => [c.from, c.to])).toEqual([[0, 1], [1, 2], [2, 5], [5, 6]]);
  });
});

it("says the keys in a sentence", () => {
  expect(describeCaps(capsOf("ciwFriday<Esc>"))).toBe("c, i, w, type “Friday”, Esc");
  expect(describeCaps(capsOf("G$"))).toBe("capital G, dollar");
});
