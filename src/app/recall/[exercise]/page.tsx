import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EXERCISE_IDS, getExercise } from "@/features/recall/exercises";
import { RecallExercise } from "@/features/recall/RecallExercise";

interface Props {
  params: Promise<{ exercise: string }>;
}

// A static export has only the pages listed below.
export const dynamicParams = false;

export function generateStaticParams() {
  return EXERCISE_IDS.map((exercise) => ({ exercise }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { exercise: id } = await params;
  const exercise = getExercise(id);
  if (!exercise) return {};
  return { title: `${exercise.name} · Recall`, description: exercise.description };
}

export default async function RecallExercisePage({ params }: Props) {
  const { exercise: id } = await params;
  const exercise = getExercise(id);
  if (!exercise) notFound();
  return <RecallExercise id={exercise.id} />;
}
