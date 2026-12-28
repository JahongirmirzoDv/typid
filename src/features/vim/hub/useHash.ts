"use client";

import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

/** What stands after the # of the address, without it. Empty in the prerendered page. */
export function useHash(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => "",
  );
}

/** Changes it in place: Back still leaves the page. Null takes it away. */
export function replaceHash(hash: string | null): void {
  window.history.replaceState(null, "", hash ? `#${hash}` : window.location.pathname + window.location.search);
  // The browser says this only for a hash it changed itself.
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}
