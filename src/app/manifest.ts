import type { MetadataRoute } from "next";
import { currentBrand } from "@/lib/brand";

/**
 * Makes the member app installable ("Add to home screen"). Opens on the member home.
 * On a gym's sub-domain, or for a signed-in member, it installs as the gym's own app: the gym's
 * name under the icon, its logo or initials on the icon, its colour in the title bar.
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const brand = await currentBrand();
  const base = {
    id: "/me",
    start_url: "/me?source=home-screen",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f3f6f8",
  } satisfies MetadataRoute.Manifest;

  if (!brand) {
    return {
      ...base,
      name: "Lightfoot",
      short_name: "Lightfoot",
      description: "A way to measure how well your body moves, not just what it weighs.",
      theme_color: "#0f4c3f",
      icons: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    };
  }
  const icon = brand.iconUrl;
  return {
    ...base,
    id: `/me?gym=${brand.slug}`,
    name: brand.name,
    short_name: brand.shortName.slice(0, 24),
    description: `${brand.name}. Powered by Lightfoot.`,
    theme_color: brand.palette.vivid,
    icons: [
      { src: icon("192"), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: icon("512"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: icon("maskable"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
