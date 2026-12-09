import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'F-sports',
    short_name: 'F-sports',
    description: 'Times de futsal com elenco, escalação e avaliação de habilidades.',
    start_url: '/times',
    display: 'standalone',
    background_color: '#0b1a3a',
    theme_color: '#0b1a3a',
    lang: 'pt-BR',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
