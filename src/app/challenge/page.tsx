import type { Metadata } from "next";
import { ChallengePage } from "@/features/challenge";

export const metadata: Metadata = {
  title: "Typing challenge",
  description:
    "Race a friend on the same text. Finish a typing test, send the link, and see who is faster. Free, with no sign-up.",
};

export default function Challenge() {
  return <ChallengePage />;
}
