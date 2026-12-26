import type { Metadata } from "next";
import { VisualsGallery } from "@/features/learn/VisualsGallery";

export const metadata: Metadata = {
  title: "Keyboard and hands pictures",
  description:
    "A review page that shows every state of the keyboard, hands and number-pad pictures used in Typid's lessons.",
  robots: { index: false },
};

export default function VisualsPage() {
  return <VisualsGallery />;
}
