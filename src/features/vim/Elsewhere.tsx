import { ELSEWHERE_AS_OF, elsewhereOf } from "@/content/vim/elsewhere";
import { Ticked } from "./Ticked";

/** What is different with a command in other editors, a line for each. Nothing where it is the same everywhere. */
export function Elsewhere({ skill, className = "" }: { skill: string; className?: string }) {
  const notes = elsewhereOf(skill);
  if (notes.length === 0) return null;
  return (
    <div className={`flex flex-col gap-2 rounded-theme border border-line p-4 leading-relaxed text-sub ${className}`}>
      {notes.map(({ editor, says }) => (
        <p key={editor}>
          <span className="font-medium text-text">
            In {editor}, {ELSEWHERE_AS_OF}:
          </span>{" "}
          <Ticked text={says} />
        </p>
      ))}
    </div>
  );
}
