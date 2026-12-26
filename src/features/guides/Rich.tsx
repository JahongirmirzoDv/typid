import { Kbd } from "@/ui";
import { parseInline } from "./inline";

/** Guide text with its marked keys drawn as key caps. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((part, i) =>
        part.type === "key" ? (
          // A key cap never breaks across two lines.
          <span key={i} className="whitespace-nowrap">
            <Kbd>{part.value}</Kbd>
          </span>
        ) : (
          part.value
        ),
      )}
    </>
  );
}
