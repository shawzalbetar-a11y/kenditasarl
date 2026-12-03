import {DiscoveryProvider} from '@/components/discovery/DiscoveryProvider';
import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { IBM_Plex_Sans_Arabic } from 'next/font/google';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import '../globals.css';

const ibmPlexSansArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-ibm-plex-sans-arabic',
});

export async function generateMetadata({
  params: { locale },
}: {
  params: { locale: string };
}): Promise<Metadata> {
  const safeLocale = routing.locales.includes(locale as any) ? locale : routing.defaultLocale;
  const tMeta = await getTranslations({ locale: safeLocale, namespace: 'Metadata' });

  return {
    title: {
      default: tMeta('siteTitleDefault'),
      template: '%s | Kendin Tasarla',
    },
    description: tMeta('siteDescription'),
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: '32x32' },
        { url: '/images/logo-192.png', type: 'image/png', sizes: '192x192' },
        { url: '/images/logo.png', type: 'image/png', sizes: '500x500' },
      ],
      apple: [
        { url: '/images/logo-192.png', sizes: '192x192', type: 'image/png' },
      ],
      shortcut: '/favicon.ico',
    },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default async function LocaleLayout({
  children,
  params: { locale }
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  if (!routing.locales.includes(locale as any)) {
    notFound();
  }

  const messages = await getMessages();
  const dir = locale === 'ar' ? 'rtl' : 'ltr';

  return (
    <html lang={locale} dir={dir}>
      <body className={`${ibmPlexSansArabic.className} bg-background text-textPrimary flex flex-col min-h-screen overflow-x-hidden w-full max-w-full`}>
        <NextIntlClientProvider messages={messages}>
          <DiscoveryProvider><Header />
          <main className="flex-grow pt-28 md:pt-32 w-full max-w-full overflow-x-hidden">
            {children}
          </main>
          <Footer /></DiscoveryProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
