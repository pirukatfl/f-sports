import type { Metadata, Viewport } from 'next';
import { Archivo, Geist_Mono } from 'next/font/google';
import { InstallPrompt } from '@/components/InstallPrompt';
import { RegisterSW } from '@/components/RegisterSW';
import { ToastProvider } from '@/components/Toaster';
import './globals.css';

const display = Archivo({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-display' });
const mono = Geist_Mono({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'F-sports',
  description: 'Monte seu time de futsal, convide a galera e avalie as habilidades.',
  appleWebApp: { capable: true, title: 'F-sports', statusBarStyle: 'default' },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/icons/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/icons/apple-touch-icon.png',
  },
};

export const viewport: Viewport = { themeColor: '#f6f8fb', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${display.variable} ${mono.variable}`}>
      <body suppressHydrationWarning>
        <ToastProvider>
          {children}
          <InstallPrompt />
          <RegisterSW />
        </ToastProvider>
      </body>
    </html>
  );
}
