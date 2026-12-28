import type { Metadata } from "next";
import { BoxGallery } from "@/features/vim/box/BoxGallery";

export const metadata: Metadata = {
  title: "Vim practice box",
  description: "A review page with the practice box of the Vim course, one task of each kind, and the pictures that go with it.",
  robots: { index: false },
};

export default function VimBoxPage() {
  return <BoxGallery />;
}
