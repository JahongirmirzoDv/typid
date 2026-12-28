import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Ticked } from "./Ticked";

it("keeps a short command on one line, and lets a long one break", () => {
  const keys = (text: string) => renderToStaticMarkup(<Ticked text={text} />);
  // Broken after :w this would look like two commands. The blank stays a plain one, for whoever copies it.
  expect(keys("Type `:w ~/copy.txt` now.")).toMatch(/class="whitespace-pre [^"]*">:w ~\/copy\.txt<\/kbd>/);
  expect(keys("`git config --global core.editor nano`")).toContain('class="whitespace-pre-wrap ');
});
