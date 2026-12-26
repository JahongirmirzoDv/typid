import type { Metadata } from "next";
import { StartPage } from "@/features/onboarding/StartPage";

export const metadata: Metadata = {
  title: "Get started",
  description:
    "Tell Typid where you are starting from: new to touch typing, typing while looking at the keys, or already touch typing. A short placement test shows where to begin.",
};

export default function Page() {
  return <StartPage />;
}
