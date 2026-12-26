import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MODE_IDS, modeInfo } from "@/features/practice/catalog";
import { PracticePlayer } from "@/features/practice/PracticePlayer";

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
  const mode = modeInfo(id);
  if (!mode) return {};
  return { title: `${mode.title} · Practice`, description: `${mode.about} Trains: ${mode.trains.toLowerCase()}.` };
}

export default async function PracticeModePage({ params }: Props) {
  const { mode: id } = await params;
  const mode = modeInfo(id);
  if (!mode) notFound();
  return <PracticePlayer id={mode.id} />;
}
