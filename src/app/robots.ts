import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    // /rsvp is left out on purpose: crawlers must reach it to see its noindex header.
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/volunteer', '/mc', '/api/'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
