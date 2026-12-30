import type { Metadata } from "next";
import { SupportPage } from "@/features/guides/SupportPage";

export const metadata: Metadata = {
  title: "Support Typid",
  description: "Typid is a free touch-typing school with no ads and no accounts. How you can help it to go on.",
};

export default function Support() {
  return <SupportPage />;
}
