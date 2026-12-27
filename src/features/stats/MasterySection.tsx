"use client";

import dynamic from "next/dynamic";
import { Component, type ReactNode } from "react";
import { useSyncStatus } from "@/features/sync/status";
import { LINKS } from "./links";
import { CardLink, Section } from "./Section";

function Fallback({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-theme border border-dashed border-line p-8 text-center text-sm text-sub">
      <p>{children}</p>
      <p className="mt-4">
        <CardLink href={LINKS.learn}>Open the course</CardLink>
      </p>
    </div>
  );
}

/** The map is another feature's component, loaded as its own chunk so the rest of the page never waits for it. */
const MasteryMap = dynamic(() => import("@/features/learn/MasteryMap").then((m) => m.MasteryMap), {
  loading: () => <Fallback>Loading your mastery map…</Fallback>,
});

/** Keeps the rest of the stats page standing if the map cannot be loaded or drawn. */
class MapBoundary extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError(): { broken: boolean } {
    return { broken: true };
  }

  render() {
    if (this.state.broken) {
      return <Fallback>The mastery map could not be shown just now. Your lights are safe: load the page again to see them.</Fallback>;
    }
    return this.props.children;
  }
}

/** The mastery map: three lights for every key. */
export function MasterySection() {
  // The map reads what is known about the keys once. When syncing brought something in, it starts afresh.
  const arrived = useSyncStatus((s) => s.arrived);
  return (
    <Section
      id="mastery"
      title="Mastery map"
      lead="Do you really know each key? Three lights say so: where it is, which finger presses it, and typing it without looking."
    >
      <MapBoundary>
        <MasteryMap key={arrived} />
      </MapBoundary>
    </Section>
  );
}
