import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pager",
    short_name: "Pager",
    start_url: "/chat",
    display: "standalone",
    background_color: "#10191C",
    theme_color: "#10191C",
    icons: [
      { src: "/branding/pager-app-icon.png", sizes: "1024x1024", type: "image/png", purpose: "any" },
    ],
  };
}
