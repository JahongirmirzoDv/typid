import { Fragment } from "react";
import { ELSEWHERE_AS_OF, elsewhereOf } from "@/content/vim/elsewhere";
import type { CommandGroup } from "./groups";
import { namesOf } from "./names";

/** Dark ink on white, three columns, whatever the theme is. Two pages for the whole course. */
const PRINT_CSS = `
@media print {
  @page { size: portrait; margin: 10mm 11mm; }
  html, body { background: #fff !important; }
  #main { max-width: none !important; padding: 0 !important; display: block !important; }
  .vim-sheet { display: block !important; color: #111; font-size: 8.2pt; line-height: 1.28; }
  .vim-sheet .parts { columns: 3; column-gap: 6mm; column-rule: 0.2mm solid #ccc; }
  .vim-sheet h1 { font-size: 14pt; font-weight: 600; }
  .vim-sheet h2 { font-size: 9.5pt; font-weight: 600; margin: 0 0 1mm; padding-bottom: 0.5mm; border-bottom: 0.3mm solid #111; break-after: avoid; }
  .vim-sheet dl { margin-bottom: 3.5mm; }
  .vim-sheet dl > div { break-inside: avoid; display: grid; grid-template-columns: 19mm minmax(0, 1fr); gap: 1.5mm; padding: 0.55mm 0; }
  .vim-sheet dl > .long { display: block; }
  .vim-sheet dt { font-weight: 600; }
  .vim-sheet dt span { margin-right: 1.6mm; }
  .vim-sheet dd { color: #333; }
}
`;

/** Characters of a command that fit beside its sentence. A longer one stands above it. */
const FITS = 10;

/** The editors that do not have a command, for the end of its line. */
function notIn(skillId: string): string {
  const editors = elsewhereOf(skillId).flatMap((note) => (note.missing ? [note.editor] : []));
  return editors.length > 0 ? ` Not in ${editors.join(" or ")}.` : "";
}

/** What the page prints: every command with its keys and what it does. It is not on the screen. */
export function CheatSheet({ groups, met }: { groups: readonly CommandGroup[]; met: boolean }) {
  return (
    <>
      {/* In place, not in <head>: it goes away with the page. */}
      <style>{PRINT_CSS}</style>
      <div className="vim-sheet hidden" data-testid="cheat-sheet">
        <div className="mb-[3mm] flex items-baseline justify-between">
          <h1>{met ? "My Vim commands" : "Vim commands"}</h1>
          <p>Typid</p>
        </div>
        <div className="parts">
          {groups.map((group) => (
            <section key={group.id}>
              <h2>{group.title}</h2>
              <dl>
                {group.skills.map((skill) => {
                  const { names, note } = namesOf(skill.keys);
                  return (
                    <div key={skill.id} className={names.some((name) => name.length > FITS) ? "long" : undefined}>
                      <dt className="font-mono">
                        {names.map((name) => (
                          <Fragment key={name}>
                            <span className="inline-block">{name}</span>{" "}
                          </Fragment>
                        ))}
                        {note && <span className="inline-block font-sans font-normal">{note}</span>}
                      </dt>
                      <dd>
                        {skill.does}
                        {notIn(skill.id)}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ))}
        </div>
        {groups.some((group) => group.skills.some((skill) => notIn(skill.id))) && (
          <p className="mt-3">What this sheet says about VS Code and JetBrains editors is {ELSEWHERE_AS_OF}.</p>
        )}
      </div>
    </>
  );
}
