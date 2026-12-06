"use client";

import { useState, useEffect } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { Link } from '@/i18n/routing';
import { auth, db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, getDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { Trash2, Minus, Plus, ShoppingBag, Loader2, PenTool, Eye } from 'lucide-react';
import { getProductFrontImage } from '@/lib/products';
import { isColorMatch, normalizeSize, getStockAndKeyForSize, getLocalizedColorName } from '@/lib/colorTranslations';
import { normalizeGarmentType, resolveBlankImageUrlForFace } from '@/lib/printPlacementConfig';
import { parseCanvasJsonFaces } from '@/lib/bundlePreview';
import Image from 'next/image';
import AddressSelectionModal from '@/components/checkout/AddressSelectionModal';
import DeliveryMethodModal from '@/components/checkout/DeliveryMethodModal';
import MatchingCartGroup from '@/components/cart/MatchingCartGroup';
import BundlePieceThumbnail from '@/components/matching/BundlePieceThumbnail';
import {
  groupCartItems,
  getCartSkuDemand,
  type CartItemRecord,
} from '@/lib/matchingCart';
import type { MatchingCollectionTemplate } from '@/lib/matchingCollections';
import { useCheckoutStore } from '@/store/useCheckoutStore';
import { useRouter } from '@/i18n/routing';

const isMockStorageUrl = (url?: string) => {
  if (!url) return false;
  return url.includes('/api/mock-storage/') || url.startsWith('http://localhost:') || url.startsWith('http://127.0.0.1:');
};

export default function CartPage() {
  const t = useTranslations('Cart');
  const locale = useLocale();
  const [items, setItems] = useState<CartItemRecord[]>([]);
  const [bundleTemplates, setBundleTemplates] = useState<Record<string, MatchingCollectionTemplate>>({});
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const router = useRouter();

  const { setCheckoutData } = useCheckoutStore();
  const [addresses, setAddresses] = useState<any[]>([]);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [isDeliveryModalOpen, setIsDeliveryModalOpen] = useState(false);
  const [selectedAddressForDelivery, setSelectedAddressForDelivery] = useState<any>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        fetchCartItems(currentUser.uid);
      } else {
        setItems([]);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const fetchCartItems = async (uid: string) => {
    setLoading(true);
    try {
      const q = query(collection(db, 'cart_items'), where('user_id', '==', uid));
      const snap = await getDocs(q);

      const itemPromises = snap.docs.map(async (cartDoc) => {
        const data = cartDoc.data();

        // Fetch product details
        let title = '';
        let maxStock = 0;
        let imageUrl = data.preview_image_url || '';
        let colorName = '';
        let hydratedBlankImages: Record<string, string> | undefined =
          data.blank_images && typeof data.blank_images === 'object'
            ? { ...data.blank_images }
            : undefined;
        let hydratedProductFamily: string | undefined = data.product_family || data.garment_type;
        let hydratedMugMeta: Record<string, any> | undefined = data.mug_meta;
        const isBlankItem = data.design_type === 'blank';
        const isReadyItem = data.design_type === 'ready';

        try {
          const prodSnap = await getDoc(doc(db, 'products', data.product_id));
          if (prodSnap.exists()) {
            const prodData = prodSnap.data();
            title = prodData[`name_${locale}`] || prodData.name_en;
            const isPhoneProduct =
              hydratedProductFamily === 'phone_case' ||
              Boolean(data.brand_id && data.model_id) ||
              prodData.customization_config?.garmentType === 'phone_case' ||
              prodData.productType === 'phone_case';
            if (!hydratedProductFamily) {
              hydratedProductFamily = isPhoneProduct
                ? 'phone_case'
                : normalizeGarmentType(
                    prodData.customization_config?.garmentType ||
                      prodData.productType ||
                      prodData.category_id ||
                      prodData.category ||
                      ''
                  );
            }
            if (!hydratedMugMeta && hydratedProductFamily === 'mug' && prodData.mug_meta) {
              hydratedMugMeta = prodData.mug_meta;
            }

            let matchedVariantData: Record<string, any> | null = null;
            let totalVariantsCount = 0;
            const resolvedColor =
              data.color ||
              (data.variant_id && data.variant_id.includes('_')
                ? data.variant_id.slice(0, data.variant_id.lastIndexOf('_'))
                : data.variant_id || '');

            if (data.variant_id) {
              const lastUnder = data.variant_id.lastIndexOf('_');
              const color = resolvedColor;
              const size = data.size || (lastUnder !== -1 ? data.variant_id.slice(lastUnder + 1) : '');
              const allVarsSnap = await getDocs(collection(db, 'products', data.product_id, 'variants'));
              totalVariantsCount = allVarsSnap.docs.length;

              for (const vDoc of allVarsSnap.docs) {
                const vData = vDoc.data();
                const matchesDoc =
                  data.variant_doc_id
                    ? vDoc.id === data.variant_doc_id
                    : isColorMatch(color, vData) || vDoc.id === data.variant_id;
                if (matchesDoc) {
                  matchedVariantData = vData;
                  colorName =
                    data[`color_name_${locale}`] ||
                    data.color_name ||
                    vData[`colorName_${locale}`] ||
                    vData.colorName_en ||
                    vData.colorName_ar ||
                    color;

                  if (vData.sizes && Object.keys(vData.sizes).length > 0) {
                    const sizeInfo = getStockAndKeyForSize(vData.sizes, size);
                    maxStock = sizeInfo ? sizeInfo.stock : (Number(vData.sizes[size]) || 0);
                  } else if (vData.size && normalizeSize(vData.size) === normalizeSize(size)) {
                    maxStock = Number(vData.stock) || 0;
                  } else if (typeof vData.stock === 'number') {
                    maxStock = Number(vData.stock) || 0;
                  }

                  if (!imageUrl) {
                    if (isBlankItem || (Boolean(data.bundle_id) && data.design_type === 'custom')) {
                      imageUrl = data.blank_image_url || vData.blankImageUrl || vData.blank_image_front || vData.mockup_front || '';
                    } else if (vData.readyImageUrl || vData.image_front) {
                      imageUrl = vData.readyImageUrl || vData.image_front;
                    }
                  }

                  break;
                }
              }

              // Fallback to single variant if only 1 exists
              if (!colorName && allVarsSnap.docs.length === 1) {
                const vDoc = allVarsSnap.docs[0];
                const vData = vDoc.data();
                matchedVariantData = vData;
                colorName = vData[`colorName_${locale}`] || vData.colorName_en || vData.colorName_ar || color;
                if (vData.sizes) {
                  const sizeInfo = getStockAndKeyForSize(vData.sizes, size);
                  maxStock = sizeInfo ? sizeInfo.stock : (Number(vData.sizes[size]) || 0);
                }
                if (!imageUrl) {
                  if (isBlankItem) {
                    imageUrl = vData.blank_image_front || vData.mockup_front || '';
                  } else if (vData.image_front) {
                    imageUrl = vData.image_front;
                  }
                }
              }
            }

            // Read-only hydration of per-face blank mockups for legacy cart items missing blank_images
            if (data.canvas_json && !isPhoneProduct) {
              const parsedFaces = parseCanvasJsonFaces(data.canvas_json);
              const nextBlanks: Record<string, string> = { ...(hydratedBlankImages || {}) };
              let addedBlank = false;
              for (const f of parsedFaces) {
                if (f.mugPanoramaSheet || f.normalizedFaceKey === 'mug_full_wrap') continue;
                if (nextBlanks[f.faceKey] || nextBlanks[f.normalizedFaceKey]) continue;
                const resolvedFaceBlank = resolveBlankImageUrlForFace({
                  rawImages: prodData.images,
                  targetFace: f.normalizedFaceKey,
                  selectedColor: resolvedColor,
                  variantData: matchedVariantData,
                  allowSingleColorFallback: totalVariantsCount <= 1,
                  isPhoneCase: false,
                });
                if (resolvedFaceBlank) {
                  nextBlanks[f.normalizedFaceKey] = resolvedFaceBlank;
                  addedBlank = true;
                }
              }
              if (addedBlank) {
                hydratedBlankImages = nextBlanks;
              }
            }
          }

          if (!imageUrl && !isBlankItem && data.design_id) {
            const designSnap = await getDoc(doc(db, 'designs', data.design_id));
            if (designSnap.exists()) {
              const dData = designSnap.data();
              imageUrl = dData.preview_image_url || dData.blank_image_url || imageUrl;
            }
          }

          if (!imageUrl) {
            const prefType: 'blank' | 'ready' =
              isBlankItem || (Boolean(data.bundle_id) && data.design_type === 'custom')
                ? 'blank'
                : 'ready';
            imageUrl = data.blank_image_url || await getProductFrontImage(data.product_id, prefType, data.color);
          }
        } catch (e) {
          console.error(e);
        }

        return {
          id: cartDoc.id,
          ...data,
          ...(hydratedBlankImages && Object.keys(hydratedBlankImages).length > 0
            ? { blank_images: hydratedBlankImages }
            : {}),
          ...(hydratedProductFamily ? { product_family: hydratedProductFamily } : {}),
          ...(hydratedMugMeta ? { mug_meta: hydratedMugMeta } : {}),
          title,
          maxStock,
          colorName: colorName || (data.variant_id ? data.variant_id.split('_')[0] : ''),
          imageUrl: imageUrl || 'https://via.placeholder.com/200'
        } as CartItemRecord;
      });

      const resolvedItems = await Promise.all(itemPromises);
      // Sort by created_at desc
      resolvedItems.sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

      // Load bundle template policies & missing bundle titles (read-only)
      const templateIds = Array.from(
        new Set(resolvedItems.map((i) => i.bundle_template_id).filter(Boolean) as string[]),
      );
      const missingTitleBundleIds = Array.from(
        new Set(
          resolvedItems
            .filter((i) => i.bundle_id && !i.bundle_title)
            .map((i) => i.bundle_id!) as string[],
        ),
      );
      const [tplEntries, draftEntries] = await Promise.all([
        Promise.all(
          templateIds.map(async (tid) => {
            try {
              const snap = await getDoc(doc(db, 'matching_collection_templates', tid));
              return snap.exists() ? ([tid, { id: snap.id, ...snap.data() } as MatchingCollectionTemplate] as const) : null;
            } catch {
              return null;
            }
          }),
        ),
        Promise.all(
          missingTitleBundleIds.map(async (bid) => {
            try {
              const snap = await getDoc(doc(db, 'matching_bundle_drafts', bid));
              return snap.exists() ? ([bid, snap.data()?.title || ''] as const) : null;
            } catch {
              return null;
            }
          }),
        ),
      ]);
      const nextTemplates: Record<string, MatchingCollectionTemplate> = {};
      for (const entry of tplEntries) {
        if (entry) nextTemplates[entry[0]] = entry[1];
      }
      setBundleTemplates(nextTemplates);

      const titleMap = new Map<string, string>();
      for (const entry of draftEntries) {
        if (entry && entry[1]) titleMap.set(entry[0], entry[1]);
      }
      setItems(
        resolvedItems.map((it) =>
          it.bundle_id && !it.bundle_title && titleMap.has(it.bundle_id)
            ? { ...it, bundle_title: titleMap.get(it.bundle_id) }
            : it,
        ),
      );
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const updateQuantity = async (id: string, currentQty: number, maxStock: number, change: number) => {
    const target = items.find((i) => i.id === id);
    const newQty = currentQty + change;
    if (newQty < 1) return;
    if (change > 0 && target) {
      const demand = getCartSkuDemand(
        items,
        target.product_id,
        target.variant_doc_id || target.variant_id,
        target.size,
      );
      if (demand + change > maxStock) return;
    } else if (newQty > maxStock) {
      return;
    }

    // Optimistic update
    setItems(prev => prev.map(item => item.id === id ? { ...item, quantity: newQty } : item));

    try {
      await updateDoc(doc(db, 'cart_items', id), { quantity: newQty });
    } catch (err) {
      console.error(err);
      fetchCartItems(user.uid);
    }
  };

  const [clearing, setClearing] = useState(false);

  const removeItem = async (id: string) => {
    setItems(prev => prev.filter(item => item.id !== id));
    try {
      await deleteDoc(doc(db, 'cart_items', id));
    } catch (err) {
      console.error(err);
      fetchCartItems(user.uid);
    }
  };

  const removeGroup = async (bundleId: string) => {
    const toDelete = items.filter((item) => item.bundle_id === bundleId);
    if (!toDelete.length) return;
    setItems((prev) => prev.filter((item) => item.bundle_id !== bundleId));
    try {
      await Promise.all(toDelete.map((item) => deleteDoc(doc(db, 'cart_items', item.id))));
    } catch (err) {
      console.error(err);
      if (user) fetchCartItems(user.uid);
    }
  };

  const clearCart = async () => {
    if (!user || items.length === 0 || clearing) return;
    if (!window.confirm(t('clearCartConfirm') || 'Are you sure you want to clear your cart?')) {
      return;
    }
    setClearing(true);
    const previousItems = [...items];
    setItems([]); // optimistic clear
    try {
      const q = query(collection(db, 'cart_items'), where('user_id', '==', user.uid));
      const snap = await getDocs(q);
      const deletePromises = snap.docs.map(d => deleteDoc(d.ref));
      await Promise.all(deletePromises);
    } catch (err) {
      console.error(err);
      setItems(previousItems);
    } finally {
      setClearing(false);
    }
  };

  const subtotal = items.reduce((acc, item) => acc + (item.unit_price * item.quantity), 0);
  const { groups, standalone } = groupCartItems(items);

  const handleCheckoutClick = async () => {
    if (!user) return;
    setIsCheckingOut(true);
    try {
      const q = query(collection(db, 'addresses'), where('user_id', '==', user.uid));
      const snap = await getDocs(q);
      if (snap.empty) {
        router.push('/account/addresses?returnTo=/cart');
        return;
      }
      setAddresses(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setIsAddressModalOpen(true);
    } catch (e) {
      console.error(e);
      alert(t('checkoutError') || 'Error fetching addresses');
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleAddressSelect = (addr: any) => {
    setIsAddressModalOpen(false);
    setSelectedAddressForDelivery(addr);
    setIsDeliveryModalOpen(true);
  };

  const handleDeliveryConfirm = (method: 'shipping' | 'express', fee: number, distance: number) => {
    setCheckoutData({
      selectedAddress: selectedAddressForDelivery,
      deliveryMethod: method,
      deliveryFee: fee,
      distance
    });
    setIsDeliveryModalOpen(false);
    router.push('/checkout');
  };

  if (loading) {
    return <div className="min-h-screen pt-32 text-center text-gray-500">{t('loading')}</div>;
  }

  if (!user || items.length === 0) {
    return (
      <div className="min-h-screen pt-32 pb-16 px-4 max-w-[95rem] mx-auto flex flex-col items-center justify-center text-center">
        <ShoppingBag className="w-32 h-32 text-gray-200 mb-8" />
        <h1 className="text-3xl md:text-4xl font-bold mb-4">{t('title')}</h1>
        <p className="text-gray-500 text-lg mb-8">{t('emptyMessage')}</p>
        <Link href="/" className="bg-[var(--color-primary)] text-white px-8 py-4 rounded-xl font-bold text-lg hover:opacity-90 transition-all hover:-translate-y-1 shadow-lg">
          {t('startShopping')}
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-background)] pt-24 sm:pt-28 pb-16 px-3 sm:px-4 md:px-8">
      <div className="max-w-[95rem] mx-auto">

        {/* Cart Header: Title and Clear Cart Button */}
        <div className="flex items-center justify-between gap-3 mb-6 pb-2 border-b border-border/40">
          <div className="flex items-baseline gap-2 sm:gap-3">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-[var(--color-text)]">
              {t('title')}
            </h1>
            <span className="text-xs sm:text-sm font-semibold text-gray-500 bg-gray-100 px-2.5 py-0.5 rounded-full">
              {items.length}
            </span>
          </div>

          <button
            type="button"
            onClick={clearCart}
            disabled={clearing}
            className="flex items-center gap-1.5 text-xs sm:text-sm text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 active:scale-95 px-3 py-1.5 sm:py-2 rounded-xl font-semibold transition-all border border-red-200/70 disabled:opacity-50 cursor-pointer"
            title={t('clearCart')}
          >
            {clearing ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
            <span>{t('clearCart')}</span>
          </button>
        </div>

        <div className="flex flex-col lg:flex-row gap-8 lg:gap-10">

          {/* Cart Items List */}
          <div className="flex-1 flex flex-col gap-4 sm:gap-6">
            {items.some((it) => it.design_type === 'custom' || Boolean(it.canvas_json) || Boolean(it.bundle_id)) && (
              <div
                role="note"
                className="rounded-2xl border border-violet-200 bg-violet-50/75 px-4 py-3.5 sm:px-5 sm:py-4 flex items-start gap-3 text-slate-800 shadow-2xs"
              >
                <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0 mt-0.5">
                  <Eye className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="font-bold text-sm sm:text-base text-slate-900">
                    {t('reviewDesignsNoticeTitle')}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {t('reviewDesignsNoticeBody')}
                  </p>
                </div>
              </div>
            )}

            {groups.map((group) => (
              <MatchingCartGroup
                key={group.bundleId}
                group={group}
                allCartItems={items}
                template={group.templateId ? bundleTemplates[group.templateId] : null}
                onUpdateQuantity={(item, delta) =>
                  updateQuantity(item.id, item.quantity, item.maxStock ?? 0, delta)
                }
                onRemovePiece={(item) => removeItem(item.id)}
                onRemoveGroup={removeGroup}
              />
            ))}

            {standalone.map(item => {
              const isPhoneCase =
                item.product_family === 'phone_case' ||
                Boolean(item.brand_id && item.model_id);
              const [fallbackColor, fallbackSize] = item.variant_id ? item.variant_id.split('_') : ['', ''];
              const color = item.color || fallbackColor;
              const size = item.size || fallbackSize;
              const displayBrandName =
                item[`brand_name_${locale}`] || item.brand_name || item.brand_id || '';
              const displayModelName =
                item[`model_name_${locale}`] || item.model_name || item.model_id || '';
              const displayColorName =
                item[`color_name_${locale}`] || item.color_name || item.colorName || color;
              const hideStandardSize =
                isPhoneCase && String(size || '').trim().toLowerCase() === 'standard';
              const productHref = isPhoneCase
                ? `/products/${item.product_id}?brandId=${encodeURIComponent(item.brand_id || '')}&modelId=${encodeURIComponent(item.model_id || '')}${item.variant_doc_id ? `&variantId=${encodeURIComponent(item.variant_doc_id)}` : ''}`
                : `/products/${item.product_id}`;
              const editDesignHref = item.design_type === 'custom' && item.design_id
                ? `/design-studio/${item.product_id}?designId=${encodeURIComponent(item.design_id)}&cartItemId=${encodeURIComponent(item.id)}${isPhoneCase ? `&brandId=${encodeURIComponent(item.brand_id || '')}&modelId=${encodeURIComponent(item.model_id || '')}${item.variant_doc_id ? `&variantId=${encodeURIComponent(item.variant_doc_id)}` : ''}` : ''}${color ? `&color=${encodeURIComponent(color)}` : ''}`
                : null;

              return (
                <div
                  key={item.id} id={item.id}
                  className="scroll-mt-28 target:ring-2 target:ring-amber-500 bg-white rounded-2xl p-3 sm:p-5 shadow-sm border border-border/60 hover:border-gray-300 transition-all flex flex-row gap-3 sm:gap-5 relative group"
                >
                  {/* Product Image Thumbnail */}
                  {item.design_type === 'custom' || Boolean(item.canvas_json) ? (
                    <div className="self-center sm:self-start shrink-0">
                      <BundlePieceThumbnail
                        item={item}
                        sizeClass="w-24 h-24 sm:w-32 sm:h-32"
                        showFaceSwitcher
                        enableLightbox
                      />
                    </div>
                  ) : (
                    <Link
                      href={productHref}
                      className="w-24 h-24 sm:w-32 sm:h-32 rounded-xl overflow-hidden bg-gray-50 shrink-0 relative block border border-gray-100 self-center sm:self-start"
                    >
                      <Image
                        src={item.imageUrl || 'https://via.placeholder.com/200'}
                        alt={item.title || item.product_name || ''}
                        fill
                        sizes="(max-width: 640px) 96px, 128px"
                        className="object-cover"
                        unoptimized={isMockStorageUrl(item.imageUrl)}
                      />
                    </Link>
                  )}

                  {/* Product Details Column */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      {/* Top Row: Title + Delete Button */}
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={productHref}
                          className="font-bold text-sm sm:text-base md:text-lg text-[var(--color-text)] hover:text-[var(--color-primary)] transition-colors line-clamp-2 leading-snug"
                        >
                          {item.title}
                        </Link>

                        {/* Individual Remove Button (Always clearly visible & accessible on mobile) */}
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="p-1.5 sm:p-2 text-red-500 sm:text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all shrink-0 active:scale-95 cursor-pointer -mt-1 -mr-1 rtl:-mr-0 rtl:-ml-1"
                          title={t('remove')}
                          aria-label={t('remove')}
                        >
                          <Trash2 className="w-4 h-4 sm:w-5 sm:h-5 text-red-500 sm:text-gray-400 sm:group-hover:text-red-500" />
                        </button>
                      </div>

                      {/* Phone Case Metadata or Apparel Color & Size Badges */}
                      <div className="flex flex-wrap items-center gap-2 mt-1 sm:mt-2 text-xs text-gray-500 font-medium">
                        {isPhoneCase && displayBrandName && (
                          <div className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md border border-slate-200 font-semibold">
                            <span>{t('brand')}: <strong className="text-slate-900">{displayBrandName}</strong></span>
                          </div>
                        )}
                        {isPhoneCase && displayModelName && (
                          <div className="bg-blue-50 text-blue-900 px-2 py-0.5 rounded-md border border-blue-200 font-semibold">
                            <span>{t('phoneModel')}: <strong className="text-blue-950">{displayModelName}</strong></span>
                          </div>
                        )}
                        {isPhoneCase && item.case_type && (
                          <div className="bg-gray-50 px-2 py-0.5 rounded-md border border-gray-200">
                            <span>{t('caseType')}: <strong className="text-gray-700">{item.case_type}</strong></span>
                          </div>
                        )}
                        {color && (
                          <div className="flex items-center gap-1.5 bg-gray-50 px-2 py-0.5 rounded-md border border-gray-100">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-gray-300 shadow-xs shrink-0"
                              style={{ backgroundColor: color === 'navy' ? '#000080' : color }}
                              title={displayColorName || color}
                            />
                            <span className="capitalize">{displayColorName || color}</span>
                          </div>
                        )}
                        {size && !hideStandardSize && (
                          <div className="bg-gray-50 px-2 py-0.5 rounded-md border border-gray-100">
                            <span>{t('size')}: <strong className="text-gray-700">{/^standard$/i.test(String(size).trim()) ? t('oneSize') : size}</strong></span>
                          </div>
                        )}
                        {isPhoneCase && item.print_method && (
                          <div className="bg-purple-50 text-purple-900 px-2 py-0.5 rounded-md border border-purple-200 font-semibold">
                            <span>{t('printMethod')}: <strong>{item.print_method}</strong></span>
                          </div>
                        )}
                        {item.placement_mode === 'free' ? (
                          <div className="w-full flex items-center justify-between gap-1.5 bg-amber-500/10 text-amber-900 text-xs font-bold px-2.5 py-1.5 rounded-lg border border-amber-300 mt-1">
                            <span className="flex items-center gap-1">
                              <span>⚡</span>
                              <span>{locale === 'tr' ? 'Serbest Yerleşim Modu' : locale === 'en' ? 'Free Placement Mode' : 'الوضع الحر (تصميم حر بكامل الواجهة)'}</span>
                            </span>
                            <span className="text-[10px] text-amber-800 font-semibold bg-amber-100/90 border border-amber-200 px-2 py-0.5 rounded-md">
                              {locale === 'tr' ? 'Sorumluluk Reddi Onaylı ✓' : locale === 'en' ? 'Disclaimer Acknowledged ✓' : 'إخلاء المسؤولية مقبول ✓'}
                            </span>
                          </div>
                        ) : item.placement_name ? (
                          <div className="w-full flex items-center gap-1.5 bg-amber-50/90 text-amber-900 text-xs font-semibold px-2.5 py-1 rounded-lg border border-amber-200 mt-1">
                            <span>🎯</span>
                            <span className="font-bold">{item.placement_name}</span>
                          </div>
                        ) : null}
                        {editDesignHref && (
                          <div className="w-full mt-1">
                            <Link
                              href={editDesignHref}
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary)] hover:underline px-2 py-1 rounded-lg bg-slate-50 border border-slate-200"
                            >
                              <PenTool size={13} />
                              <span>{t('editDesign')}</span>
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Bottom Row: Price & Quantity Controls */}
                    <div className="flex items-center justify-between gap-2 mt-3 sm:mt-4 pt-2 border-t border-gray-50 sm:border-0 sm:pt-0">
                      {/* Unit Price */}
                      <span className="font-black text-base sm:text-xl text-[var(--color-primary)] whitespace-nowrap">
                        {item.unit_price} ₺
                      </span>

                      {/* Quantity Controls */}
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center h-8 sm:h-9 bg-gray-50 border border-gray-200 rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, item.quantity, item.maxStock ?? 0, -1)}
                            disabled={item.quantity <= 1}
                            className="w-8 sm:w-9 h-full flex items-center justify-center text-gray-600 hover:bg-gray-200 active:bg-gray-300 disabled:opacity-40 transition-colors cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="w-8 sm:w-9 text-center font-bold text-xs sm:text-sm text-gray-800">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, item.quantity, item.maxStock ?? 0, 1)}
                            disabled={item.quantity >= (item.maxStock ?? 0)}
                            className="w-8 sm:w-9 h-full flex items-center justify-center text-gray-600 hover:bg-gray-200 active:bg-gray-300 disabled:opacity-40 transition-colors cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                        {(item.maxStock ?? 0) > 0 && item.quantity >= (item.maxStock ?? 0) && (
                          <span className="text-[10px] text-red-500 font-bold">{t('maxStockWarning')}</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Order Summary */}
          <div className="w-full lg:w-96 flex-shrink-0">
            <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-border/50 sticky top-28">
              <h2 className="text-xl font-bold mb-6 text-[var(--color-text)]">{t('title')}</h2>

              <div className="flex justify-between items-center mb-6">
                <span className="text-gray-500 font-medium">{t('subtotal')}</span>
                <span className="text-2xl font-black text-[var(--color-primary)]">{subtotal} ₺</span>
              </div>

              <div className="h-px w-full bg-border/60 my-6"></div>

              <button
                onClick={handleCheckoutClick}
                disabled={isCheckingOut}
                className="w-full py-4 rounded-xl font-bold text-lg bg-[var(--color-action)] text-white hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {isCheckingOut && <Loader2 size={20} className="animate-spin" />}
                {t('checkout')}
              </button>
            </div>
          </div>

        </div>
      </div>

      <AddressSelectionModal
        isOpen={isAddressModalOpen}
        onClose={() => setIsAddressModalOpen(false)}
        addresses={addresses}
        onSelect={handleAddressSelect}
      />

      <DeliveryMethodModal
        isOpen={isDeliveryModalOpen}
        onClose={() => setIsDeliveryModalOpen(false)}
        address={selectedAddressForDelivery}
        subtotal={subtotal}
        onConfirm={handleDeliveryConfirm}
      />
    </div>
  );
}
