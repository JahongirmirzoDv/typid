import Link from "next/link";
import { Bar } from "./Bar";
import type { StageLights } from "./view";

/** Every command as a small light, by stage: grey for new ones, brighter with each light that is on. */
export function LightsMap({ stages }: { stages: readonly StageLights[] }) {
  return (
    <ul className="grid grid-cols-1 gap-x-10 gap-y-1 sm:grid-cols-2">
      {stages.map(({ stage, commands, met, learned }) => (
        <li key={stage.id}>
          <Link href={`/vim/commands/#stage-${stage.id}`} className="-mx-2 flex items-center justify-between gap-4 rounded-md px-2 py-2 hover:bg-surface-2">
            <span className="min-w-0">
              <span className="block text-sm text-text">{stage.title}</span>
              <span className="block text-xs text-sub">
                {learned > 0 ? `${learned} of ${commands.length} learned` : met > 0 ? `${met} of ${commands.length} met` : `${commands.length} commands`}
              </span>
            </span>
            <span aria-hidden className="flex shrink-0 gap-0.5 sm:gap-[3px]">
              {commands.map((c) => (
                <Bar key={c.skill.id} on={c.on} of={c.of} met={c.met} />
              ))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
