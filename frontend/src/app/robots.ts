import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/chat/" }, sitemap: "https://pager-chat.vercel.app/sitemap.xml" };
}
