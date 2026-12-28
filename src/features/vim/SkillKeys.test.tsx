import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VIM_SKILLS, vimSkill } from "@/content/vim/skills";
import { SkillKeys } from "./SkillKeys";

/** What stands on the caps, and what stands beside them. */
function seen(keys: string) {
  const html = renderToStaticMarkup(<SkillKeys keys={keys} />);
  const plain = (text: string) => text.replace(/<[^>]+>/g, "").replaceAll("&#x27;", "'").replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
  return { caps: [...html.matchAll(/<kbd[^>]*>(.*?)<\/kbd>/g)].map((m) => plain(m[1])), beside: plain(html.replace(/<kbd.*?<\/kbd>/g, "")) };
}

describe("SkillKeys", () => {
  it("shows a backtick as the key it is", () => {
    expect(seen("``").caps).toEqual(["``"]);
    expect(seen(vimSkill("marks")!.keys).caps).toEqual(["ma", "`a", "'a"]);
  });

  it("gives each command its own cap, and leaves out no key of any command", () => {
    expect(seen(":w  :q  :wq  :q!").caps).toEqual([":w", ":q", ":wq", ":q!"]);
    for (const { keys } of VIM_SKILLS) {
      const { caps, beside } = seen(keys);
      expect((caps.join("") + beside).replaceAll(" ", ""), keys).toBe(keys.replace(/ \(([a-z ]+)\)$/, "$1").replaceAll(" ", ""));
    }
  });

  it("says in plain words when it works", () => {
    expect(seen("Esc (half a command)")).toEqual({ caps: ["Esc"], beside: "half a command" });
  });
});
