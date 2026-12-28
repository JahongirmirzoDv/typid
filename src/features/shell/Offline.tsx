"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useUi } from "@/store/ui";
import { Button, toast } from "@/ui";
import { ASK_MS, CACHE_PREFIX, MESSAGE, WORKER_URL, warmUrls, whenControlChanges, whenWaiting } from "./offlineRules";

function watchConnection(notify: () => void): () => void {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}

/** False only while the browser reports no connection. Prerendered HTML assumes there is one. */
function useOnline(): boolean {
  return useSyncExternalStore(
    watchConnection,
    () => navigator.onLine,
    () => true,
  );
}

/**
 * Development has no service worker: it would store dev bundles and serve
 * them back after the code changed. This also removes one left behind by a
 * production preview on the same address, and the caches it made.
 */
function retireWorker(): void {
  navigator.serviceWorker
    .getRegistrations()
    .then((found) => found.forEach((registration) => void registration.unregister()))
    .catch(() => {});
  if ("caches" in window) {
    caches
      .keys()
      .then((names) => names.filter((name) => name.startsWith(CACHE_PREFIX)).forEach((name) => void caches.delete(name)))
      .catch(() => {});
  }
}

/**
 * Registers public/sw.js and follows its updates. Returns the cleanup.
 *
 * The rule throughout: a new worker never takes over, and the page never
 * reloads, under someone who is typing. The whole path is written out at the
 * top of public/sw.js; the two decisions are `whenWaiting` and
 * `whenControlChanges` in offlineRules.ts.
 *
 * `offerUpdate` is called once, when there is a new version for the learner
 * to take; the function it receives applies it.
 */
function followWorker(offerUpdate: (apply: () => void) => void): () => void {
  const sw = navigator.serviceWorker;
  let registration: ServiceWorkerRegistration | null = null;
  let following: ServiceWorker | null = null;
  let controlled = sw.controller !== null;
  let firstInstall = false;
  /** Until this time, a change of worker is one this page asked for. */
  let askedUntil = 0;
  let offered = false;
  let told = false;
  let reloading = false;
  let stopped = false;
  const timers: number[] = [];

  const typing = () => useUi.getState().typing;

  const reload = () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  };

  /** Asks the waiting worker to take over. False when no worker is waiting. */
  const ask = (ifAlone: boolean): boolean => {
    const waiting = registration?.waiting;
    if (!waiting) return false;
    askedUntil = performance.now() + ASK_MS;
    waiting.postMessage({ type: MESSAGE.takeOver, ifAlone });
    return true;
  };

  /** The learner pressed Reload. */
  const apply = () => {
    // The worker answers by taking control, and that reloads the page (see
    // onControlChange). If it has taken over already, or does not answer,
    // reload all the same: pages always come fresh from the network.
    if (ask(false)) timers.push(window.setTimeout(reload, ASK_MS));
    else reload();
  };

  /** The toast, once, and only when nobody is typing. */
  const tell = () => {
    if (!offered || told || typing()) return;
    told = true;
    toast("A new version is ready. Reload to get it.");
  };

  const offer = () => {
    if (stopped) return;
    if (!offered) {
      offered = true;
      offerUpdate(apply);
    }
    tell();
  };

  const onWaiting = (atLoad: boolean) => {
    // No controller means this is the first install, not an update.
    if (stopped || !registration?.waiting || !sw.controller) return;
    const action = whenWaiting({ atLoad, typing: typing(), online: navigator.onLine });
    if (action === "hold") return; // looked at again when the connection returns
    if (action === "apply" && ask(true)) {
      // With another tab open the worker stays where it is. Say so then.
      timers.push(window.setTimeout(() => onWaiting(false), ASK_MS));
      return;
    }
    offer();
  };

  const onControlChange = () => {
    const action = whenControlChanges({
      wasControlled: controlled,
      firstInstall,
      asked: performance.now() < askedUntil,
      typing: typing(),
    });
    controlled = true;
    if (action === "reload") reload();
    else if (action === "offer") offer();
    else if (action === "warm") {
      // This page loaded before the worker existed. Hand over what it loaded,
      // so it works offline from the first visit.
      const loaded = performance.getEntriesByType("resource").map((entry) => entry.name);
      sw.controller?.postMessage({
        type: MESSAGE.warm,
        page: window.location.href,
        urls: warmUrls(loaded, window.location.origin),
      });
    }
  };

  const follow = (worker: ServiceWorker | null) => {
    if (!worker || worker === following) return;
    following = worker;
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed") onWaiting(false);
    });
  };

  const start = () => {
    sw.register(WORKER_URL, { updateViaCache: "none" }).then(
      (found) => {
        if (stopped) return;
        registration = found;
        firstInstall = found.active === null;
        found.addEventListener("updatefound", () => follow(found.installing));
        follow(found.installing);
        onWaiting(true);
      },
      () => {
        // No worker here (a private window, blocked storage). The site still works online.
      },
    );
  };

  const onOnline = () => onWaiting(false);

  sw.addEventListener("controllerchange", onControlChange);
  window.addEventListener("online", onOnline);
  const stopWatchingUi = useUi.subscribe(tell);
  // After the page has loaded, so the worker's downloads do not slow it down.
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });

  return () => {
    stopped = true;
    sw.removeEventListener("controllerchange", onControlChange);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("load", start);
    stopWatchingUi();
    timers.forEach((timer) => window.clearTimeout(timer));
  };
}

/**
 * Moving to a page by a link fetches its data and not its HTML, which is what a
 * reload asks for. So name each page the learner goes to, and the worker stores
 * it if it is not there yet. The page the visit began with needs no such help.
 */
function useKeepOpenedPages(): void {
  const path = usePathname();
  const told = useRef(path);
  useEffect(() => {
    if (told.current === path) return;
    told.current = path;
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.controller?.postMessage({ type: MESSAGE.warm, page: window.location.href, urls: [] });
  }, [path]);
}

/**
 * Offline support for the whole site. Render once in the root layout, as a
 * direct child of <body>, after <Footer />.
 *
 * - Registers the service worker, in production builds only.
 * - Shows a small note under the footer while the browser is offline.
 * - When a new version has been deployed, says so with a toast and keeps a
 *   Reload button under the footer, neither of them while someone is typing.
 */
export function OfflineSupport() {
  const online = useOnline();
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null);
  useKeepOpenedPages();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      retireWorker();
      return;
    }
    return followWorker((apply) => setApplyUpdate(() => apply));
  }, []);

  // Always in the page, so screen readers announce the note when it appears.
  // `order-last` keeps it below the footer wherever the layout mounts it.
  return (
    <div
      role="status"
      className="fade-while-typing no-print order-last mx-auto w-full max-w-6xl px-4 text-xs text-sub sm:px-8"
    >
      {!online ? (
        <p className="flex items-center gap-2 pb-5">
          <WifiOff aria-hidden size={14} className="shrink-0" />
          You are offline: practice still works.
        </p>
      ) : applyUpdate ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-5">
          A new version is ready.
          <Button size="sm" onClick={applyUpdate}>
            <RefreshCw aria-hidden size={14} />
            Reload
          </Button>
        </p>
      ) : null}
    </div>
  );
}
