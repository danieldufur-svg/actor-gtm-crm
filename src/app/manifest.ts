import type { MetadataRoute } from "next";

/** Lets phones install the CRM ("Add to Home Screen"): own icon, full screen, no browser bar. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Actor Labs GTM CRM (prototype)",
    short_name: "GTM CRM",
    description: "Lead-to-live pipeline for heavy-equipment deployments. Prototype, not an official Actor product.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#2b2d31",
    theme_color: "#25272a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
