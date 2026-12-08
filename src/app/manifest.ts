import type { MetadataRoute } from "next";

/** Makes the member app installable ("Add to home screen"). Opens on the member home. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/me",
    name: "Lightfoot",
    short_name: "Lightfoot",
    description: "A way to measure how well your body moves, not just what it weighs.",
    start_url: "/me?source=home-screen",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f3f6f8",
    theme_color: "#0f4c3f",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
