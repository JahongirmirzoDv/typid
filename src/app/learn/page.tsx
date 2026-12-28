import type { Metadata } from "next";
import { StructuredData } from "@/features/guides/StructuredData";
import { courseLd } from "@/features/guides/jsonLd";
import { CourseMap } from "@/features/learn/CourseMap";
import { VimCourseCard } from "@/features/vim/hub/VimCard";

/** The course's name and what it is. Search engines read both twice: in the page's tags and in the structured data. */
const TITLE = "Learn to touch type";
const DESCRIPTION =
  "The whole Typid course on one page: 12 stages and 81 short units that teach where every key is and which finger presses it. Free, and nothing is locked.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
};

export default function LearnPage() {
  return (
    <>
      <StructuredData data={courseLd({ name: TITLE, description: DESCRIPTION })} />
      <CourseMap />
      <VimCourseCard />
    </>
  );
}
