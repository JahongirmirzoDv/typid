"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { ButtonLink, PageHeader } from "@/ui";
import { readChallenge } from "./challenge";
import { NoRace, Race } from "./Race";

/** True when the part of the address after the "#" only names a place on this page: "#main", from "Skip to content". */
function isPlace(hash: string): boolean {
  return hash.length > 1 && document.getElementById(hash.slice(1)) !== null;
}

/**
 * The part of the address after the "#", kept up to date. Going to a place on
 * the page is not another challenge: the one from before stays, on the page
 * and in the address, where the next reload finds it.
 */
function watchHash() {
  let last = "";
  const read = () => {
    if (!isPlace(window.location.hash)) last = window.location.hash;
    return last;
  };

  /**
   * Calls `listener` when the address changes. A link typed or pasted into the
   * address bar sends "hashchange"; one pressed inside the site does not, and is
   * heard through the browser's Navigation API, where there is one.
   */
  const subscribe = (listener: () => void) => {
    const { navigation } = window as { navigation?: EventTarget };
    const onHashChange = () => {
      const { pathname, search, hash } = window.location;
      if (hash !== read()) window.history.replaceState(null, "", pathname + search + last);
      listener();
    };
    // The router changes the address in the middle of drawing the page: let it finish first.
    const later = () => queueMicrotask(listener);
    window.addEventListener("hashchange", onHashChange);
    navigation?.addEventListener("currententrychange", later);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      navigation?.removeEventListener("currententrychange", later);
    };
  };

  return { read, subscribe };
}

/** What `watchHash` reads; `null` until the page can read its address. */
function useHash(): string | null {
  const [{ read, subscribe }] = useState(watchHash);
  return useSyncExternalStore(subscribe, read, () => null);
}

const STEPS = [
  { title: "Take a typing test", detail: "Pick any time, number of words or quote." },
  { title: "Send your friend the link", detail: "Press “Challenge a friend” next to your result, then copy the link or send it." },
  { title: "See who is faster", detail: "Your friend types the same text and races against you. Then they can send it back." },
];

function HowItWorks() {
  return (
    <div className="flex max-w-2xl flex-col items-start gap-8">
      <ol className="flex flex-col gap-5">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex gap-4">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-surface font-mono text-main">
              {i + 1}
            </span>
            <div>
              <h2 className="font-medium text-text">{step.title}</h2>
              <p className="mt-1 text-sub">{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-sm text-sub">No sign-up is needed. The whole challenge is in the link, and only the people you send it to have it.</p>
      <ButtonLink href="/" variant="primary" size="lg">
        Take a test
      </ButtonLink>
    </div>
  );
}

/**
 * A challenge from a friend, read from the address, or how to set one when the
 * address holds none.
 */
export function ChallengePage() {
  const hash = useHash();
  const read = useMemo(() => (hash === null ? null : readChallenge(hash)), [hash]);
  const reason = read && !read.ok ? read.reason : null;

  return (
    <div className="flex flex-1 flex-col pb-12">
      {read?.ok ? (
        // Another link in the same tab is another race.
        <Race key={hash} challenge={read.challenge} />
      ) : (
        <PageHeader title="Typing challenge" lead="Race a friend on the same text. You do not have to be here at the same time." />
      )}
      {reason === "empty" && <HowItWorks />}
      {/* On the page before there is anything to say, so that a message which takes the place of a race is read out. */}
      <div role="status">
        {reason === "broken" && <NoRace title="This link is broken. Ask your friend to send it again." />}
        {reason === "newer" && (
          <NoRace title="Reload the page and try again.">
            <p className="mb-4">This link was made with a newer version of Typid than the one you have open.</p>
          </NoRace>
        )}
      </div>
    </div>
  );
}
