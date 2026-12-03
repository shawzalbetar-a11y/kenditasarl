"use client";

import {DiscoveryNav} from '@/components/discovery/DiscoveryNav';
import { useTranslations, useLocale } from 'next-intl';
import { Link } from '@/i18n/routing';
import { Search, ShoppingCart, User, Menu, X, Shirt, Coffee, Sparkles, Smartphone } from 'lucide-react';
import LanguageSwitcher from './LanguageSwitcher';
import { useState, useEffect } from 'react';
import { useRouter } from '@/i18n/routing';
import { auth } from '@/lib/firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { collection, query, where, onSnapshot, doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import AuthModal from '@/components/auth/AuthModal';
import { usePathname } from 'next/navigation';

export default function Header() {
  const t = useTranslations('Header');
  const discover=useTranslations('Discovery');
  const locale = useLocale();
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [isHovering, setIsHovering] = useState(false);
  const [isStudioDrawerOpen, setIsStudioDrawerOpen] = useState(false);
  const pathname = usePathname();
  const isDesignStudio = pathname.includes('/design-studio');

  // Listen to drawer and modal toggle events from design studio to hide mobile top bar
  useEffect(() => {
    const handleStudioDrawer = (e: Event) => {
      const customEvent = e as CustomEvent<{ isOpen?: boolean }>;
      setIsStudioDrawerOpen(Boolean(customEvent.detail?.isOpen));
    };
    window.addEventListener('STUDIO_DRAWER_TOGGLE', handleStudioDrawer);
    return () => {
      window.removeEventListener('STUDIO_DRAWER_TOGGLE', handleStudioDrawer);
    };
  }, []);

  useEffect(()=>{if(!isMobileMenuOpen)return;const toggle=Array.from(document.querySelectorAll<HTMLElement>('[data-shop-toggle]')).find(el=>el.offsetWidth>0);
    const drawer=document.querySelector<HTMLElement>('[data-mobile-shop] a');drawer?.focus();
    function escape(e:KeyboardEvent){if(e.key==='Escape'){setIsMobileMenuOpen(false);toggle?.focus();}}document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);},[isMobileMenuOpen]);
  // Close mobile navigation drawer on route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    let unsubscribeCart: () => void;

    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (currentUser) {
        // Enforce onboarding check globally
        try {
          const userDocRef = doc(db, 'users', currentUser.uid);
          const userDocSnap = await getDoc(userDocRef);

          if (!userDocSnap.exists() || !userDocSnap.data().full_name || (!userDocSnap.data().email && !userDocSnap.data().phone)) {
            setIsAuthModalOpen(true);
          }
        } catch (err) {
          console.error("Error checking user profile:", err);
        }

        const q = query(collection(db, 'cart_items'), where('user_id', '==', currentUser.uid));
        unsubscribeCart = onSnapshot(q, (snapshot) => {
          let count = 0;
          snapshot.forEach((doc) => {
            count += doc.data().quantity || 1;
          });
          setCartCount(count);
        }, (error) => {
          console.error("Cart snapshot error:", error);
        });
      } else {
        setCartCount(0);
        if (unsubscribeCart) unsubscribeCart();
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeCart) unsubscribeCart();
    };
  }, []);

  useEffect(() => {
    let lastScrollY = window.scrollY;

    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      setIsScrolled(currentScrollY > 20);

      if (window.innerWidth >= 768) {
        // Desktop: Hide if scrolled past 50px (hover logic will override visibility)
        setIsHidden(currentScrollY > 50);
      } else {
        // Mobile: Hide on scroll down in design studio
        if (isDesignStudio) {
          setIsHidden(currentScrollY > lastScrollY && currentScrollY > 100);
        } else {
          setIsHidden(false);
        }
      }

      lastScrollY = currentScrollY;
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (window.innerWidth >= 768) {
        // Show header only when cursor approaches the very top edge so upper page tabs/titles are not obscured
        setIsHovering(e.clientY < 48);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('mousemove', handleMouseMove);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [isDesignStudio]);

  const handleAccountClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (user) {
      router.push('/account');
    } else {
      setIsAuthModalOpen(true);
    }
  };

  const shouldHide = isHidden && !isHovering;

  // DESIGN STUDIO: Move navigation to a sleek vertical rail in the side margin
  if (isDesignStudio) {
    return (
      <>
        {/* DESKTOP VERTICAL NAVIGATION RAIL (Fixed in the side margin — lg+ only to match Studio desktop layout) */}
        <aside
          aria-label="شريط التنقل الجانبي"
          className="hidden lg:flex fixed start-2.5 sm:start-3.5 top-1/2 -translate-y-1/2 z-50 flex-col items-center select-none"
        >
          <div className="flex flex-col items-center bg-white/80 hover:bg-white/95 backdrop-blur-xl border border-gray-200/90 hover:border-orange-300 shadow-lg hover:shadow-2xl rounded-3xl p-1.5 transition-all duration-300 gap-1.5 group/dock ring-1 ring-black/5 hover:ring-orange-500/20">
            {/* Logo / Home */}
            <Link
              href="/"
              className="w-10 h-10 rounded-2xl flex items-center justify-center hover:bg-orange-50 transition-all group/item relative cursor-pointer active:scale-95"
              title={locale === 'tr' ? 'Ana Sayfa' : locale === 'en' ? 'Home' : 'الرئيسية'}
            >
              <img
                src="/images/logo-192.png"
                alt="Kendin Tasarla"
                className="w-7 h-7 object-contain group-hover/item:scale-110 transition-transform"
              />
              <span className="absolute start-full ms-3 px-2.5 py-1 bg-gray-900/95 backdrop-blur-md text-white text-xs font-bold rounded-xl whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 group-hover/item:pointer-events-auto transition-all shadow-xl z-50 border border-gray-700/60 scale-95 group-hover/item:scale-100">
                {locale === 'tr' ? 'Ana Sayfa' : locale === 'en' ? 'Home' : 'الرئيسية'}
              </span>
            </Link>

            <div className="w-6 h-px bg-gray-200/80 my-0.5" />

            {/* T-shirts */}
            <Link
              href="/tshirts"
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-gray-700 hover:text-primary hover:bg-orange-50 transition-all group/item relative cursor-pointer active:scale-95"
              title={t('tshirts')}
            >
              <Shirt size={20} className="stroke-[2.2] group-hover/item:scale-110 transition-transform" />
              <span className="absolute start-full ms-3 px-2.5 py-1 bg-gray-900/95 backdrop-blur-md text-white text-xs font-bold rounded-xl whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 group-hover/item:pointer-events-auto transition-all shadow-xl z-50 border border-gray-700/60 scale-95 group-hover/item:scale-100">
                {t('tshirts')}
              </span>
            </Link>

            {/* Hats */}
            <Link
              href="/hats"
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-gray-700 hover:text-primary hover:bg-orange-50 transition-all group/item relative cursor-pointer active:scale-95"
              title={t('hats')}
            >
              <svg className="w-5 h-5 stroke-[2.2] fill-none stroke-current group-hover/item:scale-110 transition-transform" viewBox="0 0 24 24">
                <path d="M4 14c0-4.4 3.6-8 8-8s8 3.6 8 8" />
                <path d="M2 14h18c1.5 0 2.5.8 2.5 2s-1 2-2.5 2H2" />
                <circle cx="12" cy="6.5" r="0.75" fill="currentColor" />
              </svg>
              <span className="absolute start-full ms-3 px-2.5 py-1 bg-gray-900/95 backdrop-blur-md text-white text-xs font-bold rounded-xl whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 group-hover/item:pointer-events-auto transition-all shadow-xl z-50 border border-gray-700/60 scale-95 group-hover/item:scale-100">
                {t('hats')}
              </span>
            </Link>

            {/* Mugs */}
            <Link
              href="/mugs"
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-gray-700 hover:text-primary hover:bg-orange-50 transition-all group/item relative cursor-pointer active:scale-95"
              title={t('mugs')}
            >
              <Coffee size={20} className="stroke-[2.2] group-hover/item:scale-110 transition-transform" />
              <span className="absolute start-full ms-3 px-2.5 py-1 bg-gray-900/95 backdrop-blur-md text-white text-xs font-bold rounded-xl whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 group-hover/item:pointer-events-auto transition-all shadow-xl z-50 border border-gray-700/60 scale-95 group-hover/item:scale-100">
                {t('mugs')}
              </span>
            </Link>

            {/* Phone Cases */}
            <Link
              href="/phone-cases"
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-gray-700 hover:text-primary hover:bg-orange-50 transition-all group/item relative cursor-pointer active:scale-95"
              title={t('phone_cases')}
            >
              <Smartphone size={20} className="stroke-[2.2] group-hover/item:scale-110 transition-transform" />
              <span className="absolute start-full ms-3 px-2.5 py-1 bg-gray-900/95 backdrop-blur-md text-white text-xs font-bold rounded-xl whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 group-hover/item:pointer-events-auto transition-all shadow-xl z-50 border border-gray-700/60 scale-95 group-hover/item:scale-100">
                {t('phone_cases')}
              </span>
            </Link>

            {/* Design Studio (Active Highlight) */}
            <Link
              href="/design-studio"
              className="w-10 h-10 rounded-2xl flex items-center justify-center bg-orange-500 text-white shadow-md shadow-orange-500/30 transition-all group/item relative cursor-pointer ring-2 ring-orange-300 active:scale-95"
              title={t('designYourself')}
            >
              <Sparkles size={20} className="stroke-[2.2] group-hover/item:rotate-12 transition-transform" />
              <span className="absolute start-full ms-3 px-2.5 py-1 bg-gray-900/95 backdrop-blur-md text-white text-xs font-bold rounded-xl whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 group-hover/item:pointer-events-auto transition-all shadow-xl z-50 border border-gray-700/60 scale-95 group-hover/item:scale-100">
                ✨ {t('designYourself')} ({locale === 'tr' ? 'Aktif' : locale === 'en' ? 'Active' : 'نشط'})
              </span>
            </Link>

            <div className="w-6 h-px bg-gray-200/80 my-0.5" />

            {/* Search */}
            <button
              type="button"
              onClick={() => router.push('/tshirts')}
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-gray-700 hover:text-primary hover:bg-orange-50 transition-all group/item relative cursor-pointer active:scale-95"
              title={t('search')}
            >
              <Search size={20} className="stroke-[2.2] group-hover/item:scale-110 transition-transform" />
              <span className="absolute start-full ms-3 px-2.5 py-1 bg-gray-900/95 backdrop-blur-md text-white text-xs font-bold rounded-xl whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 group-hover/item:pointer-events-auto transition-all shadow-xl z-50 border border-gray-700/60 scale-95 group-hover/item:scale-100">
                {t('search')}
              </span>
            </button>

            {/* Language Switcher */}
            <div className="group/item relative">
              <LanguageSwitcher compact direction="side" />
            </div>

            {/* Account / User */}
            <button
              type="button"
              onClick={handleAccountClick}
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-gray-700 hover:text-primary hover:bg-orange-50 transition-all group/item relative cursor-pointer active:scale-95"
              title={t('account')}
            >
              <User size={20} className="stroke-[2.2] group-hover/item:scale-110 transition-transform" />
              <span className="absolute start-full ms-3 px-2.5 py-1 bg-gray-900/95 backdrop-blur-md text-white text-xs font-bold rounded-xl whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 group-hover/item:pointer-events-auto transition-all shadow-xl z-50 border border-gray-700/60 scale-95 group-hover/item:scale-100">
                {user ? (user.displayName || t('account')) : t('account')}
              </span>
            </button>

            {/* Shopping Cart */}
            <Link
              href="/cart"
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-gray-700 hover:text-primary hover:bg-orange-50 transition-all group/item relative cursor-pointer active:scale-95"
              title={t('cart')}
            >
              <ShoppingCart size={20} className="stroke-[2.2] group-hover/item:scale-110 transition-transform" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -end-1 bg-offer text-white text-[9px] min-w-4 h-4 px-1 rounded-full flex items-center justify-center font-bold shadow-xs">
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              )}
              <span className="absolute start-full ms-3 px-2.5 py-1 bg-gray-900/95 backdrop-blur-md text-white text-xs font-bold rounded-xl whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 group-hover/item:pointer-events-auto transition-all shadow-xl z-50 border border-gray-700/60 scale-95 group-hover/item:scale-100">
                {t('cart')} ({cartCount})
              </span>
            </Link>

          </div>
        </aside>

        {/* MOBILE / TABLET TOP SLIM BAR FOR STUDIO ONLY (<1024px) */}
        <header className={`lg:hidden studio-mobile-header fixed top-1 left-2 right-2 z-50 flex items-center justify-between px-3 py-1.5 bg-white/95 backdrop-blur-md rounded-2xl border border-gray-200/90 shadow-md transition-all duration-300 ease-in-out ${isStudioDrawerOpen ? '-translate-y-28 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
          }`}>
          <Link href="/" className="flex items-center gap-1.5">
            <img src="/images/logo-192.png" alt="Kendin Tasarla" className="h-7 w-7 object-contain drop-shadow-2xs" />
            <span className="font-black text-xs tracking-tight text-gray-900">KENDİN TASARLA</span>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <Link href="/cart" className="relative p-1 text-gray-700">
              <ShoppingCart size={20} />
              {cartCount > 0 && (
                <span className="absolute -top-1 -end-1 bg-offer text-white text-[9px] min-w-4 h-4 px-1 rounded-full flex items-center justify-center font-bold">
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              )}
            </Link>
            <button
              data-shop-toggle aria-expanded={isMobileMenuOpen} onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-1 text-gray-700"
              aria-label={t("products")}
            >
              {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </header>

        {/* Mobile drawer if opened on mobile/tablet */}
        {isMobileMenuOpen && (
          <div className="lg:hidden fixed inset-x-2 top-12 z-50 rounded-2xl bg-white/95 backdrop-blur-2xl border border-white/60 shadow-xl p-2">
            <div className="px-2 pt-2 pb-3 space-y-1.5 flex flex-col">
              <Link href="/products" className="block min-h-11 px-4 py-2 font-bold">{t("products")}</Link><Link href="/matching-collections" className="block min-h-11 px-4 py-2 font-bold">{discover("nav")}</Link><Link href="/products?search=1" className="block min-h-11 px-4 py-2">{discover("find")}</Link><Link href="/tshirts" onClick={() => setIsMobileMenuOpen(false)} className="block px-4 py-2.5 rounded-xl text-base font-bold text-gray-800 hover:bg-orange-50/60">
                {t('tshirts')}
              </Link>
              <Link href="/hats" onClick={() => setIsMobileMenuOpen(false)} className="block px-4 py-2.5 rounded-xl text-base font-bold text-gray-800 hover:bg-orange-50/60">
                {t('hats')}
              </Link>
              <Link href="/mugs" onClick={() => setIsMobileMenuOpen(false)} className="block px-4 py-2.5 rounded-xl text-base font-bold text-gray-800 hover:bg-orange-50/60">
                {t('mugs')}
              </Link>
              <Link href="/phone-cases" onClick={() => setIsMobileMenuOpen(false)} className="block px-4 py-2.5 rounded-xl text-base font-bold text-gray-800 hover:bg-orange-50/60">
                {t('phone_cases')}
              </Link>
              <Link href="/design-studio" onClick={() => setIsMobileMenuOpen(false)} className="block px-4 py-2.5 rounded-xl text-base font-black text-primary bg-orange-50">
                ✨ {t('designYourself')}
              </Link>
            </div>
          </div>
        )}

        {/* Auth Modal */}
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          onSuccess={() => {
            setIsAuthModalOpen(false);
            router.push('/account');
          }}
        />
      </>
    );
  }

  return (
    <>
      <header className={`fixed top-1 md:top-3 left-0 right-0 z-50 w-full px-2 sm:px-4 lg:px-8 motion-safe:transition-all motion-safe:duration-200 flex flex-col items-center pointer-events-none ${shouldHide ? '-translate-y-[150%] opacity-0' : 'translate-y-0 opacity-100'}`}>
        <div
          className={`pointer-events-auto w-full max-w-[1720px] flex flex-col rounded-[2rem] border motion-safe:transition-all motion-safe:duration-200 shadow-xl ${isScrolled || isHovering
              ? 'bg-white/70 backdrop-blur-2xl border-white/40 shadow-black/5'
              : 'bg-white/95 backdrop-blur-xl border-white/60 shadow-black/8'
            }`}
        >
          {/* Announcement Bar (Collapsed completely on Design Studio) */}
          {!isDesignStudio && (
            <div className={`motion-safe:transition-all motion-safe:duration-200 text-center py-2 text-xs font-bold px-4 flex items-center justify-center rounded-t-[2rem] tracking-wide ${(isScrolled || isHovering) ? 'bg-primary/90 text-white shadow-xs' : 'bg-primary text-white'
              }`}>
              {t('announcement')}
            </div>
          )}

          <div className="px-5 sm:px-8">
            <div className="relative flex justify-between items-center h-16 md:h-18">

              {/* Logo */}
              <div className="flex-shrink-0 flex items-center z-10">
                <Link href="/" className="flex items-center gap-2.5 group">
                  <img
                    src="/images/logo-192.png"
                    alt="Kendin Tasarla"
                    className={`w-auto object-contain transition-all duration-300 drop-shadow-sm group-hover:scale-105 ${isScrolled ? 'h-9 md:h-11' : 'h-11 md:h-13'}`}
                  />
                  <span className="font-black text-xl md:text-2xl tracking-tight text-gray-950 group-hover:text-primary transition-colors hidden sm:inline">
                    KENDİN TASARLA
                  </span>
                </Link>
              </div>

              {/* Desktop Navigation - Mathematically Centered in Rectangle (Auto-centers regardless of items added) */}
              <DiscoveryNav/>

              {/* Icons / Actions - 4 Icons enlarged and sharp */}
              <div className="hidden xl:flex items-center space-x-4 lg:space-x-5 rtl:space-x-reverse z-10">
                <button
                  type="button"
                  onClick={() => router.push('/products?search=1')}
                  className="text-gray-700 hover:text-primary transition-colors p-1.5 rounded-full hover:bg-gray-100/80 cursor-pointer"
                  aria-label={t('search')}
                  title={t('search')}
                >
                  <Search className="w-6 h-6 stroke-[2.2]" />
                </button>
                <LanguageSwitcher />
                <button onClick={handleAccountClick} className="text-gray-700 hover:text-primary transition-colors p-1.5 rounded-full hover:bg-gray-100/80 cursor-pointer" aria-label={t('account')}>
                  <User className="w-6 h-6 stroke-[2.2]" />
                </button>
                <Link href="/cart" className="text-gray-700 hover:text-primary transition-colors relative p-1.5 rounded-full hover:bg-gray-100/80 cursor-pointer" aria-label={t('cart')}>
                  <ShoppingCart className="w-6 h-6 stroke-[2.2]" />
                  {cartCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 bg-offer text-white text-[10px] min-w-4.5 h-4.5 px-1 rounded-full flex items-center justify-center font-bold shadow-xs">
                      {cartCount > 99 ? '99+' : cartCount}
                    </span>
                  )}
                </Link>
              </div>

              {/* Mobile menu button */}
              <div className="flex items-center xl:hidden gap-3 sm:gap-4">
                <LanguageSwitcher />
                <Link href="/cart" className="text-textPrimary relative p-1.5" aria-label={t('cart')}>
                  <ShoppingCart className="w-6 h-6 stroke-[2.2]" />
                  {cartCount > 0 && (
                    <span className="absolute -top-1 -right-1 bg-offer text-white text-[10px] min-w-4.5 h-4.5 px-1 rounded-full flex items-center justify-center font-bold">
                      {cartCount > 99 ? '99+' : cartCount}
                    </span>
                  )}
                </Link>
                <button
                  data-shop-toggle aria-expanded={isMobileMenuOpen} onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                  className="text-textPrimary hover:text-primary p-1.5 cursor-pointer"
                  aria-label={t("products")}
                >
                  {isMobileMenuOpen ? <X className="w-7 h-7 stroke-[2.2]" /> : <Menu className="w-7 h-7 stroke-[2.2]" />}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Navigation Menu */}
        {isMobileMenuOpen && (
          <div data-mobile-shop onKeyDown={e=>{if(e.key==="Tab"&&!e.shiftKey&&e.target===e.currentTarget.querySelector("a:last-child"))setIsMobileMenuOpen(false);}} onClick={e=>{if((e.target as Element).closest("a"))setIsMobileMenuOpen(false);}} className="max-h-[calc(100dvh-6rem)] overflow-y-auto xl:hidden mt-2 pointer-events-auto w-full max-w-6xl rounded-[2rem] bg-white/95 backdrop-blur-2xl border border-white/60 shadow-xl overflow-hidden p-2">
            <div className="px-2 pt-2 pb-3 space-y-1.5 flex flex-col">
              <Link href="/products" className="block min-h-11 px-4 py-2 font-bold">{t("products")}</Link><Link href="/matching-collections" className="block min-h-11 px-4 py-2 font-bold">{discover("nav")}</Link><Link href="/products?search=1" className="block min-h-11 px-4 py-2">{discover("find")}</Link><Link
                href="/tshirts"
                onClick={() => setIsMobileMenuOpen(false)}
                className="block px-4 py-3 rounded-xl text-lg font-bold text-gray-800 hover:bg-orange-50/60 hover:text-primary transition-colors"
              >
                {t('tshirts')}
              </Link>
              <Link
                href="/hats"
                onClick={() => setIsMobileMenuOpen(false)}
                className="block px-4 py-3 rounded-xl text-lg font-bold text-gray-800 hover:bg-orange-50/60 hover:text-primary transition-colors"
              >
                {t('hats')}
              </Link>
              <Link
                href="/mugs"
                onClick={() => setIsMobileMenuOpen(false)}
                className="block px-4 py-3 rounded-xl text-lg font-bold text-gray-800 hover:bg-orange-50/60 hover:text-primary transition-colors"
              >
                {t('mugs')}
              </Link>
              <Link
                href="/phone-cases"
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center gap-2 px-4 py-3 rounded-xl text-lg font-bold text-gray-800 hover:bg-orange-50/60 hover:text-primary transition-colors"
              >
                <Smartphone className="w-5 h-5 text-primary" />
                <span>{t('phone_cases')}</span>
              </Link>
              <Link
                href="/design-studio"
                onClick={() => setIsMobileMenuOpen(false)}
                className="block px-4 py-3 rounded-xl text-lg font-black text-primary bg-orange-50 border border-orange-200 hover:bg-orange-100 transition-colors"
              >
                ✨ {t('designYourself')}
              </Link>
              <div className="border-t border-gray-100 my-2"></div>
              <button onClick={(e) => { handleAccountClick(e); setIsMobileMenuOpen(false); }} className="flex items-center gap-3 px-4 py-3 rounded-xl text-lg font-bold text-gray-800 hover:bg-gray-50 w-full text-start cursor-pointer">
                <User className="w-6 h-6 stroke-[2.2]" /> {t('account')}
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={() => {
          setIsAuthModalOpen(false);
          router.push('/account');
        }}
      />
    </>
  );
}
