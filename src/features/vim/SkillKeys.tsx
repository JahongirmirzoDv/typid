import { namesOf } from "./commands/names";

/** The keys of a command as the course writes them (`VimSkill.keys`): one cap for each name, never broken inside. */
export function SkillKeys({ keys }: { keys: string }) {
  const { names, note } = namesOf(keys);
  return (
    <span className="inline-flex flex-wrap items-baseline gap-1.5">
      {names.map((name) => (
        <kbd key={name} translate="no" className="whitespace-nowrap rounded-md border border-b-2 border-line bg-surface-2 px-1.5 py-px font-mono text-[0.88em] font-normal text-text">
          {name}
        </kbd>
      ))}
      {note && <span className="text-sm font-normal text-sub">{note}</span>}
    </span>
  );
}
