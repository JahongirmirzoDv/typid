import type { Metadata } from "next";
import { NotFoundPage } from "@/features/guides/NotFoundPage";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page does not exist. Go to the typing test, the course or the guides.",
};

export default function NotFound() {
  return <NotFoundPage />;
}
