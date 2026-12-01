import type { MetadataRoute } from "next";
import { INK } from "@lib/site";

// One manifest for both languages (the install name is a person's name, so it
// does not need translating). Colours = `--ink`, so the splash matches the page.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Kauã Villa Nova | Portfolio",
    short_name: "Kauã Villa Nova",
    description: "Portfolio of Kauã Villa Nova, full stack developer.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: INK,
    theme_color: INK,
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/pwa/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
