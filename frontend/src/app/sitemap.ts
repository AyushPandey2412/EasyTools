import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: "https://pager-chat.vercel.app/", changeFrequency: "weekly", priority: 1 },
    { url: "https://pager-chat.vercel.app/calculators/age", changeFrequency: "monthly", priority: 0.4 },
  ];
}
