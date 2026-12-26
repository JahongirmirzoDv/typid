import type { Metadata } from "next";
import { Trainer } from "@/features/trainer/Trainer";

export const metadata: Metadata = {
  title: "Smart trainer: drills for your weakest keys",
  description:
    "Short drills of real words built around the keys you type slowest and miss most. See every key go from weak to strong, and pick your own target speed.",
};

export default function TrainerPage() {
  return <Trainer />;
}
