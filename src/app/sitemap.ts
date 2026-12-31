import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

// The sign-in page is the only public, indexable page.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/login`, changeFrequency: 'yearly', priority: 1 }];
}
