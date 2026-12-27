// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/ui";
import { formatCode, newCode } from "./code";
import { lookUp, syncNow, turnOff, turnOn, useSyncStatus, type SyncStatus } from "./engine";
import { readSync, type SyncState } from "@/store/syncState";
import { SyncRow } from "./SyncRow";

vi.mock("./engine", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./engine")>()),
  loadStatus: vi.fn(),
  lookUp: vi.fn(),
  syncNow: vi.fn(),
  turnOff: vi.fn(),
  turnOn: vi.fn(),
}));
vi.mock("@/store/syncState", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/store/syncState")>()), readSync: vi.fn(() => null) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const status = (over: Partial<SyncStatus>) =>
  act(() => useSyncStatus.setState({ on: false, working: false, syncedAt: null, problem: null, triedAt: null, failures: 0, ...over }));
const open = () => host.querySelector("dialog[open]") ?? host;
const button = (name: string) => [...open().querySelectorAll("button")].find((b) => b.textContent?.trim() === name) as HTMLButtonElement;
const said = () => (host.textContent ?? "").replace(/\s+/g, " ");
/** The line that says how things stand. */
const line = () => host.querySelector<HTMLElement>("[data-sync-status]")!;
/** What the page reads out as it changes, outside any dialog. */
const readOut = () => [...host.querySelectorAll("[role=status]")].filter((el) => !el.closest("dialog")).map((el) => el.textContent).join("");
const toasts = () => host.querySelector('[aria-live="polite"]')!.textContent;
/** The newest message: older ones, also of the tests before, stay for a while. */
const lastToast = () => host.querySelector('[aria-live="polite"]')!.lastElementChild?.textContent;
/** What a device that syncs with `code` remembers. */
const stored = (code: string): SyncState => ({ code, device: "d", past: null, version: "1", syncedAt: Date.now(), comparedAt: null, dirty: false, met: true, mark: null });
/** From now on, turning sync on works. */
const startsSync = () =>
  vi.mocked(turnOn).mockImplementation(async (code) => {
    vi.mocked(readSync).mockReturnValue(stored(code));
    status({ on: true });
    return null;
  });
/** Presses a button and lets the work behind it finish. */
async function press(name: string) {
  expect(button(name), `the button "${name}"`).toBeTruthy();
  await act(async () => {
    button(name).click();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}
async function typeCode(text: string) {
  const field = open().querySelector<HTMLInputElement>("input[type=text]")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(async () => {
  // jsdom draws no dialogs.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); this.dispatchEvent(new Event("close")); };
  vi.mocked(turnOn).mockReset().mockResolvedValue(null);
  vi.mocked(turnOff).mockReset().mockResolvedValue(null);
  vi.mocked(syncNow).mockReset().mockResolvedValue(null);
  vi.mocked(lookUp).mockReset().mockResolvedValue("found");
  vi.mocked(readSync).mockReset().mockReturnValue(null);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  status({});
  await act(async () => root.render(<><SyncRow /><Toaster /></>));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("while sync is off", () => {
  it("says what it does, what leaves the device, and that it is a choice", () => {
    expect(said()).toContain("Sync is off");
    expect(said()).toContain("locked on this device before it is sent");
    expect([button("Turn sync on"), button("I have a code")].every(Boolean)).toBe(true);
  });

  it("shows a new code, and starts only when the learner has kept it", async () => {
    await press("Turn sync on");
    const code = open().querySelector("[data-code]")!.textContent!;
    expect(code).toMatch(/^(?:[0-9A-Z]{4}-){5}[0-9A-Z]{4}$/);
    expect(said()).toContain("nobody can bring it back");
    expect(button("Start syncing").disabled).toBe(true);
    act(() => open().querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    await press("Start syncing");
    expect(turnOn).toHaveBeenCalledExactlyOnceWith(code.replace(/-/g, ""));
  });

  it("starts nothing when the learner closes the code again, and shows the same code the next time", async () => {
    await press("Turn sync on");
    const code = open().querySelector("[data-code]")!.textContent!;
    act(() => open().querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    await press("Cancel");
    expect(turnOn).not.toHaveBeenCalled();
    // It may be on a piece of paper by now.
    await press("Turn sync on");
    expect(open().querySelector("[data-code]")!.textContent).toBe(code);
    expect(button("Start syncing").disabled).toBe(true);
  });

  it("makes a new code once the last one was used", async () => {
    startsSync();
    await press("Turn sync on");
    const code = open().querySelector("[data-code]")!.textContent!;
    act(() => open().querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    await press("Start syncing");
    vi.mocked(readSync).mockReturnValue(null);
    status({ on: false });
    await press("Turn sync on");
    expect(open().querySelector("[data-code]")!.textContent).not.toBe(code);
  });

  it("says so when sync could not be turned on, and keeps the code for another try", async () => {
    vi.mocked(turnOn).mockResolvedValue("storage");
    await press("Turn sync on");
    const code = open().querySelector("[data-code]")!.textContent!;
    act(() => open().querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    await press("Start syncing");
    expect(toasts()).toContain("did not let Typid read or save its data");
    await press("Turn sync on");
    expect(open().querySelector("[data-code]")!.textContent).toBe(code);
  });

  it("tells a learner whose other device syncs already to enter its code instead", async () => {
    await press("Turn sync on");
    expect(open().textContent).toContain(
      "Does your other device sync already? Then choose Cancel here, choose I have a code, and enter the code of that device.",
    );
  });

  it("says in the dialog whether the code was copied, where it can be seen and heard", async () => {
    const before = toasts();
    const writeText = vi.fn().mockRejectedValue(new Error("refused"));
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await press("Turn sync on");
    const result = () => open().querySelector("[role=status]")!.textContent;
    expect(result()).toBe("");
    await press("Copy the code");
    expect(result()).toBe("This could not be copied. Write the code down instead.");
    writeText.mockResolvedValue(undefined);
    await press("Copy the code");
    expect(writeText).toHaveBeenLastCalledWith(open().querySelector("[data-code]")!.textContent);
    expect(result()).toBe("Copied.");
    // A message at the foot of the page would lie under the dialog.
    expect(toasts()).toBe(before);
    await press("Cancel");
    await press("Turn sync on");
    expect(result()).toBe("");
  });

  it("joins with a code from another device, however it is typed", async () => {
    const code = await newCode();
    await press("I have a code");
    expect(said()).toContain("put together");
    await typeCode(formatCode(code).toLowerCase());
    await press("Join");
    expect(lookUp).toHaveBeenCalledWith(code);
    expect(turnOn).toHaveBeenCalledExactlyOnceWith(code);
  });

  it("says who will see what, before anything is joined", async () => {
    await press("I have a code");
    expect(open().textContent).toContain("Only enter a code from a device of your own.");
    expect(open().textContent).toContain("Everyone who has the code can see your progress, your texts and the name on your certificate.");
  });

  describe("while a code is looked up", () => {
    let answer: (found: "found") => void;
    let code: string;
    /** The site answers at last. */
    const arrive = () => act(async () => {
      answer("found");
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    beforeEach(async () => {
      vi.mocked(lookUp).mockImplementation(() => new Promise((resolve) => (answer = resolve)));
      code = await newCode();
      await press("I have a code");
      await typeCode(code);
      await press("Join");
      expect(button("Looking…")).toBeTruthy();
    });

    it("joins nothing after Cancel, and starts afresh the next time", async () => {
      await press("Cancel");
      await press("I have a code");
      expect(button("Join").disabled).toBe(true);
      await arrive();
      expect(turnOn).not.toHaveBeenCalled();
      expect(open().querySelector("input")!.value).toBe("");
    });

    it("joins nothing after Esc", async () => {
      await act(async () => (open() as HTMLDialogElement).close());
      await arrive();
      expect(turnOn).not.toHaveBeenCalled();
    });

    it("joins nothing once the learner went to another page", async () => {
      act(() => root.render(<Toaster />));
      await arrive();
      expect(turnOn).not.toHaveBeenCalled();
    });

    it("joins nothing when the code is changed meanwhile: what is in the field counts", async () => {
      await typeCode(code.slice(1));
      await arrive();
      expect(turnOn).not.toHaveBeenCalled();
      expect(button("Join")).toBeTruthy();
    });

    it("asks once, and keeps the focus on the button", async () => {
      button("Looking…").focus();
      await press("Looking…");
      expect(lookUp).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(button("Looking…"));
      await arrive();
      expect(turnOn).toHaveBeenCalledExactlyOnceWith(code);
    });
  });

  it("asks for another press when a code could not be looked up: nothing tries again by itself here", async () => {
    await press("I have a code");
    await typeCode(await newCode());
    const texts: Record<string, RegExp> = {
      offline: /^There is no connection right now\. Check it, then press Join again\.$/,
      often: /^There were too many requests from here\. Wait a few minutes, then press Join again\.$/,
      server: /^The site could not answer just now\. Wait a minute, then press Join again\.$/,
      unavailable: /^This address of the site cannot sync\.$/,
      storage: /^This browser did not let Typid read or save its data\./,
    };
    for (const [problem, text] of Object.entries(texts)) {
      vi.mocked(lookUp).mockResolvedValue(problem as "offline");
      await press("Join");
      expect(open().querySelector("[role=alert]")!.textContent, problem).toMatch(text);
    }
    expect(turnOn).not.toHaveBeenCalled();
  });

  it("says when the other device has it all too: only once that one has synced again", async () => {
    startsSync();
    await press("I have a code");
    await typeCode(await newCode());
    await press("Join");
    expect(lastToast()).toBe("Your devices are joined. Your other device shows it after its next sync.");
  });

  it("does not say that it is done when sync was turned off again before the first round ended", async () => {
    const before = toasts();
    // The round is ended then, and has nothing to complain about.
    vi.mocked(turnOn).mockResolvedValue(null);
    await press("I have a code");
    await typeCode(await newCode());
    await press("Join");
    expect(turnOn).toHaveBeenCalledTimes(1);
    expect(toasts()).toBe(before);
  });

  it("says what is wrong with a code, and joins nothing", async () => {
    const code = await newCode();
    await press("I have a code");
    await typeCode("ABCD-12");
    await press("Join");
    expect(open().querySelector("[role=alert]")!.textContent).toBe("A code has 24 letters and numbers. This one has 6.");
    await typeCode((code[0] === "7" ? "8" : "7") + code.slice(1));
    await press("Join");
    expect(open().querySelector("[role=alert]")!.textContent).toContain("typing mistake");
    vi.mocked(lookUp).mockResolvedValue("none");
    await typeCode(code);
    await press("Join");
    expect(open().querySelector("[role=alert]")!.textContent).toBe(
      "Nothing is saved under this code. Look at your other device: it should say Sync is on and Last synced.",
    );
    vi.mocked(lookUp).mockResolvedValue("offline");
    await press("Join");
    expect(open().querySelector("[role=alert]")!.textContent).toContain("connection");
    expect(turnOn).not.toHaveBeenCalled();
  });

  it("explains when it was turned off from another device", () => {
    status({ problem: "removed" });
    expect(said()).toContain("turned off on another device");
    expect(said()).toContain("Everything on this device is still here");
  });

  it("says only what holds whether or not a copy is still on the site", () => {
    expect(line().textContent).toBe("Sync is off. What you do here stays on this device.");
  });

  it("moves the focus to the status when the button that was pressed is gone", async () => {
    // The first round is still running: the focus does not wait for its end.
    vi.mocked(turnOn).mockImplementation(() => {
      setTimeout(() => useSyncStatus.setState({ on: true, working: true }));
      return new Promise(() => {});
    });
    await press("Turn sync on");
    act(() => open().querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    button("Start syncing").focus();
    await press("Start syncing");
    expect(turnOn).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(line());
  });

  it("leaves the focus alone when sync is turned on in another tab", () => {
    status({ on: true });
    expect(document.activeElement).toBe(document.body);
  });
});

describe("while sync is on", () => {
  beforeEach(() => {
    vi.mocked(readSync).mockReturnValue(stored("0123456789ABCDEFGHJK0000"));
    status({ on: true, syncedAt: Date.now() - 5.5 * 60_000 });
  });

  it("says when it last ran, and runs when asked", async () => {
    expect(said()).toContain("Sync is on. Last synced 5 minutes ago.");
    await press("Sync now");
    // Who asks for it may know of something that was never noted.
    expect(syncNow).toHaveBeenCalledExactlyOnceWith({ fully: true });
  });

  it("shows that it is working, and cannot be asked twice", async () => {
    button("Sync now").focus();
    status({ on: true, working: true });
    expect(line().textContent).toBe("Sync is on. Syncing…");
    expect(button("Sync now").getAttribute("aria-disabled")).toBe("true");
    await press("Sync now");
    expect(syncNow).not.toHaveBeenCalled();
    // A disabled button would lose the focus.
    expect(document.activeElement).toBe(button("Sync now"));
  });

  it("is read out when something happens, and not because time passes", () => {
    // Nothing has happened in this visit.
    expect(readOut()).toBe("");
    vi.useFakeTimers();
    try {
      const now = Date.now();
      status({ on: true, working: true, triedAt: now });
      expect(readOut()).toBe("Syncing…");
      status({ on: true, syncedAt: now, triedAt: now });
      expect(readOut()).toBe("Synced.");
      act(() => root.render(<><SyncRow key="again" /><Toaster /></>));
      act(() => void vi.advanceTimersByTime(3 * 60_000));
      expect(line().textContent).toBe("Sync is on. Last synced 3 minutes ago.");
      expect(readOut()).toBe("Synced.");
      status({ on: true, syncedAt: now, triedAt: now, problem: "offline", failures: 1 });
      expect(readOut()).toBe("There was no connection to the site. Typid tries again by itself.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("takes a code from another device now too, for two devices that were both turned on", async () => {
    await press("I have a code");
    expect(open().textContent).toContain("This device stops using the code it has now.");
    const code = await newCode();
    await typeCode(code);
    await press("Join");
    expect(turnOn).toHaveBeenCalledExactlyOnceWith(code);
  });

  it("says so when the code is the one this device has", async () => {
    const code = await newCode();
    vi.mocked(readSync).mockReturnValue(stored(code));
    await press("I have a code");
    await typeCode(code);
    await press("Join");
    expect(open().querySelector("[role=alert]")!.textContent).toBe(
      "This device already uses this code. If your other device shows the same code, they are joined.",
    );
    expect(lookUp).not.toHaveBeenCalled();
    expect(turnOn).not.toHaveBeenCalled();
  });

  it("says that turning it off here keeps the copy, and what deletes it", async () => {
    await press("Turn sync off");
    expect(open().textContent).toContain("The copy on the site stays. Keep your code: you need it to delete the copy later.");
  });

  it("moves the focus to the status after it was turned off", async () => {
    vi.mocked(turnOff).mockImplementation(async () => (status({ on: false }), null));
    await press("Turn sync off");
    button("Turn off on this device").focus();
    await press("Turn off on this device");
    expect(line().textContent).toContain("Sync is off");
    expect(document.activeElement).toBe(line());
  });

  it("shows the code again", async () => {
    expect(host.querySelector("[data-code]")).toBeNull();
    await press("Show my code");
    expect(open().querySelector("[data-code]")!.textContent).toBe("0123-4567-89AB-CDEF-GHJK-0000");
  });

  it("says in plain words what went wrong and what happens next", () => {
    status({ on: true, problem: "offline", failures: 1 });
    expect(said()).toContain("no connection");
    expect(said()).toContain("tries again by itself");
    status({ on: true, problem: "newer", failures: 1 });
    expect(said()).toContain("Reload this page");
  });

  it("can be turned off here, or everywhere", async () => {
    await press("Turn sync off");
    await press("Turn off on this device");
    expect(turnOff).toHaveBeenLastCalledWith({ removeCopy: false });
    await press("Turn sync off");
    await press("Turn off everywhere and delete the copy");
    expect(turnOff).toHaveBeenLastCalledWith({ removeCopy: true });
  });

  it("stays on, and says so, when the copy could not be deleted", async () => {
    vi.mocked(turnOff).mockResolvedValue("offline");
    await press("Turn sync off");
    await press("Turn off everywhere and delete the copy");
    expect(lastToast()).toBe("The copy could not be deleted. Sync is still on. Try again when you are online.");
  });

  // The learner is online then: being online is not what they are waiting for.
  for (const problem of ["often", "server", "busy"] as const) {
    it(`says when to try again when the copy could not be deleted, and not to go online ("${problem}")`, async () => {
      vi.mocked(turnOff).mockResolvedValue(problem);
      await press("Turn sync off");
      await press("Turn off everywhere and delete the copy");
      expect(lastToast()).toBe("The copy could not be deleted. Sync is still on. Try again in a few minutes.");
    });
  }
});
