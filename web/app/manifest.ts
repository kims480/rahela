import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Rahelah | راحلة', short_name: 'Rahelah', description: 'Verified trucks across Oman',
    start_url: '/', display: 'standalone', background_color: '#F7F9F7', theme_color: '#176B43',
    icons: [{ src: '/logo.png', sizes: '512x512', type: 'image/png', purpose: 'any' }],
  };
}
