// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OfflineSupport } from "./Offline";
import { MESSAGE } from "./offlineRules";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let path = "/vim/";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

let host: HTMLDivElement;
let root: Root;
const postMessage = vi.fn();

/** Shows a page of the site as Next does after a click on a link: only the address and what is on the page change. */
async function goTo(address: string) {
  history.pushState(null, "", address);
  path = location.pathname;
  await act(async () => root.render(<OfflineSupport />));
}

beforeEach(async () => {
  vi.stubEnv("NODE_ENV", "production");
  const registration = Object.assign(new EventTarget(), { active: {}, waiting: null, installing: null });
  const worker = Object.assign(new EventTarget(), { controller: { postMessage }, register: async () => registration });
  Object.defineProperty(navigator, "serviceWorker", { value: worker, configurable: true });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await goTo("/vim/");
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  postMessage.mockClear();
  Reflect.deleteProperty(navigator, "serviceWorker");
  vi.unstubAllEnvs();
});

it("names each page that is reached by a link to the worker, so that it opens without a connection", async () => {
  // The first page came by its address: the worker has seen it.
  expect(postMessage).not.toHaveBeenCalled();
  await goTo("/vim/vim-modes/");
  await goTo("/vim/vim-first-win/");
  // Back to one that was opened before: that counts too (public/sw.js, noteOpened).
  await goTo("/vim/vim-modes/");
  const named = ["/vim/vim-modes/", "/vim/vim-first-win/", "/vim/vim-modes/"];
  expect(postMessage.mock.calls).toEqual(named.map((page) => [{ type: MESSAGE.warm, page: location.origin + page, urls: [] }]));
});

it("names a page once, also when the page is drawn again", async () => {
  await goTo("/vim/vim-modes/");
  await goTo("/vim/vim-modes/");
  expect(postMessage).toHaveBeenCalledTimes(1);
});
