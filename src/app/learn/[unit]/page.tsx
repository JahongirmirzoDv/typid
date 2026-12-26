import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { UNIT_LIST, unitMeta } from "@/content/curriculum";
import { buildUnit } from "@/content/curriculum/build";
import { LessonPlayer } from "@/features/learn/LessonPlayer";

interface Props {
  params: Promise<{ unit: string }>;
}

// A static site has a page for each unit and nothing else under /learn/.
export const dynamicParams = false;

export function generateStaticParams() {
  return UNIT_LIST.map((u) => ({ unit: u.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { unit: id } = await params;
  const meta = unitMeta(id);
  if (!meta) return {};
  return { title: `Unit ${meta.number}: ${meta.title}`, description: meta.summary };
}

/** One unit of the course. Its steps are built here, at build time, and handed to the lesson player. */
export default async function UnitPage({ params }: Props) {
  const { unit: id } = await params;
  if (!unitMeta(id)) notFound();
  return <LessonPlayer unit={buildUnit(id)} />;
}
