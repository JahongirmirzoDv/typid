"use client";

import { ArrowRight, Signpost } from "lucide-react";
import Link from "next/link";
import { PhoneCard } from "@/features/learn/PhoneCard";
import { useProgress } from "@/store/progress";

/**
 * A one-line invitation to the first-visit question, for the home page and
 * the course map. Shown only to someone who has not said where they are
 * starting from; it renders nothing for everyone else, and nothing until
 * saved progress has loaded, so a returning learner never sees it flash.
 */
export function WelcomeCard({ className = "" }: { className?: string }) {
  const loaded = useProgress((s) => s.hydrated);
  const profile = useProgress((s) => s.profile);
  if (!loaded || profile !== null) return null;

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <Link
        href="/start/"
        className="group flex items-center gap-3 rounded-theme bg-surface px-4 py-3 text-sm transition-colors hover:bg-surface-2 motion-reduce:transition-none"
      >
        <Signpost aria-hidden className="size-5 shrink-0 text-main" />
        <span className="min-w-0 flex-1">
          <span className="font-medium text-text">New here?</span>{" "}
          <span className="text-sub">Tell us where you are starting from</span>
        </span>
        <ArrowRight aria-hidden className="size-4 shrink-0 text-sub group-hover:text-main" />
      </Link>
      <PhoneCard path="/start/" />
    </div>
  );
}
