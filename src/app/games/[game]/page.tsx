import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GAME_SLUGS, gameBySlug } from "@/features/games/catalog";
import { GamePage } from "@/features/games/GamePage";

interface Props {
  params: Promise<{ game: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return GAME_SLUGS.map((game) => ({ game }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { game: slug } = await params;
  const game = gameBySlug(slug);
  if (!game) return {};
  return { title: `${game.title}: a typing game`, description: game.description };
}

export default async function GameRoute({ params }: Props) {
  const { game: slug } = await params;
  const game = gameBySlug(slug);
  if (!game) notFound();
  return <GamePage slug={game.slug} />;
}
