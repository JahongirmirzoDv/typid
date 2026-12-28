// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { qwerty, qwertyUk } from "@/content/layouts";
import { KeyboardVisual } from "./KeyboardVisual";
import { openStage, type Stage } from "./steps/testing";

let stage: Stage;
beforeEach(() => {
  stage = openStage();
});
afterEach(() => stage.close());

const key = (code: string) => stage.host.querySelector(`[data-code="${code}"]`);

describe("KeyboardVisual", () => {
  it("draws a UK layout in the shape of a UK keyboard, whatever the shape setting says", () => {
    stage.show(<KeyboardVisual layout={qwertyUk} shape="ansi" />);
    expect(key("IntlBackslash")?.textContent).toBe("|\\");
    expect(key("Backslash")?.textContent).toBe("~#");
    stage.show(<KeyboardVisual layout={qwertyUk} blank />);
    expect(key("IntlBackslash")).not.toBeNull();
    stage.show(<KeyboardVisual layout={qwerty} shape="ansi" />);
    expect(key("IntlBackslash")).toBeNull();
  });

  it("puts what belongs to a key on the extra key only where that is a key of its own", () => {
    const renderKey = (k: { code: string }) => <i>{k.code}</i>;
    stage.show(<KeyboardVisual layout={qwertyUk} renderKey={renderKey} />);
    expect(key("IntlBackslash")?.querySelector("i")?.textContent).toBe("IntlBackslash");
    stage.show(<KeyboardVisual layout={qwerty} shape="iso" renderKey={renderKey} />);
    expect(key("IntlBackslash")).not.toBeNull();
    expect(key("IntlBackslash")?.querySelector("i")).toBeNull();
  });
});
