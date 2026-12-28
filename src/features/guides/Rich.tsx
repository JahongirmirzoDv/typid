import { Kbd } from "@/ui";
import { parseInline } from "./inline";
import { TextLink } from "./Prose";

/** Guide text with its marked keys drawn as key caps, and its links as links. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((part, i) =>
        part.type === "link" ? (
          <TextLink key={i} href={part.href}>
            {part.value}
          </TextLink>
        ) : part.type === "key" ? (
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
