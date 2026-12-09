import type { Metadata, Viewport } from 'next';
import { Press_Start_2P } from 'next/font/google';
import { RegisterSW } from '@/components/RegisterSW';
import './globals.css';

const pixel = Press_Start_2P({ weight: '400', subsets: ['latin'], variable: '--font-pixel' });

export const metadata: Metadata = {
  title: 'F-sports',
  description: 'Monte seu time de futsal, convide a galera e avalie as habilidades.',
  appleWebApp: { capable: true, title: 'F-sports', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icons/icon.svg', apple: '/icons/icon-192.png' },
};

export const viewport: Viewport = { themeColor: '#0b1a3a', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={pixel.variable}>
      <body>
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
