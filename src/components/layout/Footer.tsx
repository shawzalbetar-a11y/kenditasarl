"use client";

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import { Instagram, MessageCircle, Twitter } from 'lucide-react';
import { usePathname } from 'next/navigation';

export default function Footer() {
  const t = useTranslations('Footer'), d=useTranslations('Discovery');
  const pathname = usePathname();
  const isDesignStudio = pathname?.includes('/design-studio');

  if (isDesignStudio) {
    return null;
  }

  return (
    <footer className="bg-secondary text-white pt-12 pb-8">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">

          <div className="col-span-1 md:col-span-1">
            <Link href="/" className="mb-4 inline-flex items-center gap-2.5 group">
              <img src="/images/logo-192.png" alt="Kendin Tasarla" className="h-10 w-10 object-contain drop-shadow-xs group-hover:scale-105 transition-transform" />
              <span className="font-black text-xl tracking-tight text-white group-hover:text-primary transition-colors">KENDİN TASARLA</span>
            </Link>
            <p className="text-gray-300 text-sm mb-6">
              {t('tagline')}
            </p>
            <div className="flex space-x-4 rtl:space-x-reverse">
              <a href="#" className="text-gray-400 hover:text-primary transition-colors">
                <Instagram className="w-5 h-5" />
              </a>
              <a href="#" className="text-gray-400 hover:text-primary transition-colors">
                <Twitter className="w-5 h-5" />
              </a>
              <a href="#" className="text-gray-400 hover:text-primary transition-colors">
                <MessageCircle className="w-5 h-5" />
              </a>
            </div>
          </div>

          <div>
            <h3 className="text-lg font-semibold mb-4 text-white">{t('shopHeading')}</h3>
            <ul className="space-y-2">
              <li><Link href="/matching-collections" className="text-gray-300 hover:text-primary">{d("nav")}</Link></li><li><Link href="/tshirts" className="text-gray-300 hover:text-primary transition-colors text-sm">{t('tshirts')}</Link></li>
              <li><Link href="/hats" className="text-gray-300 hover:text-primary transition-colors text-sm">{t('hats')}</Link></li>
              <li><Link href="/mugs" className="text-gray-300 hover:text-primary transition-colors text-sm">{t('mugs')}</Link></li>
              <li><Link href="/phone-cases" className="text-gray-300 hover:text-primary transition-colors text-sm">{t('phone_cases')}</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-lg font-semibold mb-4 text-white">{t('corporateHeading')}</h3>
            <ul className="space-y-2">
              <li><Link href="/about" className="text-gray-300 hover:text-primary transition-colors text-sm">{t('about')}</Link></li>
              <li><Link href="/contact" className="text-gray-300 hover:text-primary transition-colors text-sm">{t('contact')}</Link></li>
              <li><Link href="/privacy" className="text-gray-300 hover:text-primary transition-colors text-sm">{t('privacy')}</Link></li>
              <li><Link href="/terms" className="text-gray-300 hover:text-primary transition-colors text-sm">{t('terms')}</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-lg font-semibold mb-4 text-white">{t('newsletterHeading')}</h3>
            <p className="text-gray-300 text-sm mb-4">{t('newsletterDesc')}</p>
            <form className="flex gap-2">
              <input
                type="email"
                placeholder={t('newsletterPlaceholder')}
                className="bg-gray-800 border border-gray-700 text-white px-3 py-2 rounded-md text-sm w-full focus:outline-none focus:border-primary"
              />
              <button className="bg-primary hover:bg-opacity-90 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors">
                {t('newsletterBtn')}
              </button>
            </form>
          </div>

        </div>

        <div className="border-t border-gray-800 mt-12 pt-8 flex flex-col md:flex-row justify-between items-center">
          <p className="text-gray-400 text-sm">© {new Date().getFullYear()} Kenditasarl. {t('rights')}</p>
        </div>
      </div>
    </footer>
  );
}
