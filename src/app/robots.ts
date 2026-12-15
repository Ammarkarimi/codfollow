import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** Only the landing page and public profiles are crawlable; everything else sits behind sign-in. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/p"], disallow: ["/api/", "/signin"] },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
