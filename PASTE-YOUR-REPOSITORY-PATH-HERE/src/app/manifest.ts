import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return { name: 'NiajaChow', short_name: 'NiajaChow', description: 'Order food in Ibadan', start_url: '/', display: 'standalone', background_color: '#075b35', theme_color: '#075b35',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }] };
}
