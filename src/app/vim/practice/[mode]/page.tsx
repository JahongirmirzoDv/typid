import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VIM_MODES, vimMode } from "@/features/vim/practice/catalog";
import { VimPracticePlayer } from "@/features/vim/practice/VimPracticePlayer";

interface Props {
  params: Promise<{ mode: string }>;
}

// A static export has only the pages listed below.
export const dynamicParams = false;

export function generateStaticParams() {
  return VIM_MODES.map(({ id }) => ({ mode: id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const mode = vimMode((await params).mode);
  if (!mode) return {};
  return { title: `${mode.name} · Vim practice`, description: `${mode.summary} Free Vim practice in your browser.` };
}

export default async function VimPracticeModePage({ params }: Props) {
  const mode = vimMode((await params).mode);
  if (!mode) notFound();
  return <VimPracticePlayer mode={mode.id} />;
}
