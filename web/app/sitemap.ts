import type { MetadataRoute } from 'next';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://rahela.dandywaves.com';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${SITE}/`, lastModified: now, changeFrequency: 'weekly', priority: 1, alternates: { languages: { en: `${SITE}/`, ar: `${SITE}/ar`, ur: `${SITE}/ur` } } },
    { url: `${SITE}/ar`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${SITE}/ur`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${SITE}/guide`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE}/signup`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE}/delete-account`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE}/login`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE}/llms.txt`, lastModified: now, changeFrequency: 'monthly', priority: 0.2 },
    { url: `${SITE}/developers`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
  ];
}
