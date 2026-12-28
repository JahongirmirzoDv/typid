import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MODE_IDS, isWriting, pageOf } from "@/features/practice/catalog";
import { ModeAbout } from "@/features/practice/ModeHeader";
import { MODE_PAGES } from "@/features/practice/pages";
import { PracticePlayer } from "@/features/practice/PracticePlayer";
import { YourWords } from "@/features/practice/YourWords";

interface Props {
  params: Promise<{ mode: string }>;
}

// A static export has only the pages listed below.
export const dynamicParams = false;

export function generateStaticParams() {
  return MODE_IDS.map((mode) => ({ mode }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { mode: id } = await params;
  const mode = pageOf(id);
  if (!mode) return {};
  return { title: MODE_PAGES[id].title, description: `${mode.about} Trains: ${mode.trains.toLowerCase()}.` };
}

export default async function PracticeModePage({ params }: Props) {
  const { mode: id } = await params;
  const mode = pageOf(id);
  if (!mode) notFound();
  return (
    <>
      {isWriting(mode) ? <YourWords /> : <PracticePlayer id={mode.id} />}
      <ModeAbout text={MODE_PAGES[id].text} />
    </>
  );
}
