import {
  Brain,
  CalendarCheck,
  ChartColumn,
  Dumbbell,
  Gamepad2,
  GraduationCap,
  Keyboard,
  Settings,
  SquareTerminal,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** One line shown in the command palette and on the "more" page. */
  about: string;
  /** Other words that find the page in the command palette. */
  keywords?: string;
}

/** The site's main sections, in header order. */
export const NAV: readonly NavItem[] = [
  { href: "/", label: "Test", icon: Keyboard, about: "Take a typing test" },
  { href: "/learn/", label: "Learn", icon: GraduationCap, about: "The step-by-step course" },
  {
    href: "/today/",
    label: "Today",
    icon: CalendarCheck,
    about: "Your daily session: reviews, then your next keys",
    keywords: "session daily review continue",
  },
  { href: "/recall/", label: "Recall", icon: Brain, about: "Remember where every key is" },
  { href: "/practice/", label: "Practice", icon: Dumbbell, about: "Drills for speed, accuracy and weak keys" },
  { href: "/games/", label: "Games", icon: Gamepad2, about: "Typing games" },
  {
    href: "/vim/",
    label: "Vim",
    icon: SquareTerminal,
    about: "Change text with the keyboard alone, from zero",
    keywords: "neovim editor course",
  },
  { href: "/stats/", label: "Stats", icon: ChartColumn, about: "Your progress and mastery map" },
  { href: "/settings/", label: "Settings", icon: Settings, about: "Themes, sounds, keyboard and data" },
];
