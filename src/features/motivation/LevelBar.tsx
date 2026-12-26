import { levelFor } from "@/engine/motivation";
import { ProgressBar } from "@/ui";

const NUMBER = new Intl.NumberFormat("en");

/** The learner's level with a bar showing how far the next one is. */
export function LevelBar({ xp, className = "" }: { xp: number; className?: string }) {
  const { level, into, needed } = levelFor(xp);
  return (
    <div className={className}>
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <span className="text-sm text-sub">
          Level <span className="font-mono text-xl tabular-nums text-main">{level}</span>
        </span>
        <span className="font-mono text-xs tabular-nums text-sub">
          {NUMBER.format(into)} / {NUMBER.format(needed)} XP
        </span>
      </div>
      <ProgressBar
        value={into / needed}
        label={`Level ${level}: ${NUMBER.format(into)} of ${NUMBER.format(needed)} XP towards level ${level + 1}`}
      />
    </div>
  );
}
