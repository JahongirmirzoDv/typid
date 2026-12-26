import type { Metadata } from "next";
import { ChartPage } from "@/features/guides/ChartPage";

export const metadata: Metadata = {
  title: "Printable finger chart",
  description:
    "A free printable touch-typing finger chart: the keyboard coloured by finger, with a blank keyboard to fill in from memory. Fits one landscape page.",
};

export default function Chart() {
  return <ChartPage />;
}
