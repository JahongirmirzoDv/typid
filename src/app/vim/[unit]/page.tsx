import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { vimUnitSteps } from "@/content/vim";
import { VIM_UNITS, vimUnit } from "@/content/vim/units";
import { VimUnitPlayer } from "@/features/vim/learn/VimUnitPlayer";

interface Props {
  params: Promise<{ unit: string }>;
}

// A static site has a page for each unit and nothing else at this place.
export const dynamicParams = false;

export function generateStaticParams() {
  return VIM_UNITS.map((u) => ({ unit: u.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { unit: id } = await params;
  const meta = vimUnit(id);
  if (!meta) return {};
  return { title: `Vim ${meta.number}: ${meta.title}`, description: meta.summary };
}

/** One unit of the Vim course. Its steps are put into the page at build time, so no page loads those of the others. */
export default async function VimUnitPage({ params }: Props) {
  const { unit: id } = await params;
  const unit = vimUnitSteps(id);
  if (!unit) notFound();
  return <VimUnitPlayer unit={unit} />;
}
