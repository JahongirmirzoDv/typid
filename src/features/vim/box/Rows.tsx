import { Fragment } from "react";
import { rowsOf, type Look } from "./picture";

const names = (cls: string) => cls.replace(/\S+/g, "vb-$&");

/** A text drawn by React, for pictures that do not change with every key. Looks the same as `TextSurface`. */
export function Rows({ look }: { look: Look }) {
  return (
    <div className="vb-text" aria-hidden translate="no">
      {rowsOf(look).map((row) => (
        <div key={row.number} className={`vb-row ${names(row.cls)}`}>
          <span className="vb-num">{look.lines.length > 1 ? row.number : ""}</span>
          <span className="vb-code">
            {row.spans.map((span, i) =>
              span.cls ? (
                <span key={i} className={names(span.cls)}>
                  {span.text}
                </span>
              ) : (
                <Fragment key={i}>{span.text}</Fragment>
              ),
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
