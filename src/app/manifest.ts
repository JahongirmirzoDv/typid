import type { MetadataRoute } from "next";
import { DEFAULT_THEME_ID, themeById } from "@/content/themes";

// A static export has no server: the file is written once, at build time.
export const dynamic = "force-static";

/** /manifest.webmanifest: lets a browser install Typid like an app. */
export default function manifest(): MetadataRoute.Manifest {
  const { bg } = themeById(DEFAULT_THEME_ID).colors;
  return {
    name: "Typid",
    short_name: "Typid",
    description: "A free touch-typing school. Learn where every key is and which finger presses it.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    lang: "en",
    categories: ["education"],
    // The default theme's background, so the splash screen and the title bar match the first page.
    background_color: bg,
    theme_color: bg,
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any", purpose: "any" },
      { src: "/apple-icon.png", type: "image/png", sizes: "180x180", purpose: "any" },
    ],
  };
}
