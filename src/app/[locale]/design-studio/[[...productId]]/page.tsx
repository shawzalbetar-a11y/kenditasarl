"use client";

import { templateConfig, publishedTemplateSchema } from "@/lib/printTemplate";
import { canUpdateSavedDesign, templateRevision } from "@/lib/faceCoordinates";
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useTranslations, useLocale } from 'next-intl';
import { useState, useEffect, useRef } from 'react';
import { auth, db } from '@/lib/firebase';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { getProductMedia } from '@/lib/products';
import { getCustomizationConfig, CustomizationConfig } from '@/lib/customizationConfig';
import { areSizesEquivalent, getStockAndKeyForSize, isColorMatch } from '@/lib/colorTranslations';
import { resolveImagePrintAreaGeometry } from '@/lib/coordinateMapping';
import { getHatPlacementForFace } from '@/lib/printPlacementConfig';
import { resolveProductStudioProfile } from '@/lib/productStudioProfile';
import {
  resolvePhoneCaseVariantSelection,
  resolvePhoneCaseVariantGeometry,
  type PhoneBrandRecord,
  type PhoneModelRecord,
  type PhoneCaseVariantRecord,
} from '@/lib/phoneCase';
import { buildEffectivePhoneCaseCustomizationConfig } from '@/lib/phoneCaseSnapshot';
import ProductSelector from '@/components/editor/ProductSelector';
import { Loader2, Upload, RefreshCw } from 'lucide-react';

const LoadingFallback = () => {
  const t = useTranslations('Editor');
  return <div className="h-[600px] w-full flex items-center justify-center font-bold text-xl text-zinc-500">{t('loadingCanvas')}</div>;
};

const FabricCanvas = dynamic(() => import('@/components/editor/FabricCanvas'), {
  ssr: false,
  loading: LoadingFallback
});

export default function DesignStudioPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();

  const selectedColor = searchParams.get('color');
  const selectedSize = searchParams.get('size');
  const requestedVariantId = searchParams.get('variantId');
  const requestedBrandId = searchParams.get('brandId');
  const requestedModelId = searchParams.get('modelId');
  const designIdParam = searchParams.get('designId');
  const previewToken = searchParams.get('previewToken');
  const quantityParam = searchParams.get('quantity');
  const initialQuantity = quantityParam ? Math.max(1, parseInt(quantityParam, 10) || 1) : 1;

  // Snapshot URL selection params in a ref so FabricCanvas window.history.replaceState() NEVER re-triggers loadProduct()
  const loadSeqRef = useRef(0);
  const initialParamsRef = useRef({
    color: selectedColor,
    size: selectedSize,
    variantId: requestedVariantId,
    brandId: requestedBrandId,
    modelId: requestedModelId,
    quantity: initialQuantity,
    designId: designIdParam,
  });
  initialParamsRef.current = {
    color: selectedColor,
    size: selectedSize,
    variantId: requestedVariantId,
    brandId: requestedBrandId,
    modelId: requestedModelId,
    quantity: initialQuantity,
    designId: designIdParam,
  };

  // Safe parsing of productId for catch-all route [[...productId]]
  const paramId = params.productId;
  let initialProductId = '';

  if (Array.isArray(paramId)) {
    if (paramId.length > 1) {
      console.warn("Extra path segments ignored in design studio route.");
    }
    initialProductId = paramId[0];
  } else if (typeof paramId === 'string') {
    initialProductId = paramId;
  }

  const [activeProductId, setActiveProductId] = useState<string>(initialProductId);
  useEffect(() => {
    setActiveProductId(initialProductId);
  }, [initialProductId]);
  const [productData, setProductData] = useState<any>(null);
  const [loading, setLoading] = useState(!!initialProductId);
  const [error, setError] = useState<string | null>(null);
  const t = useTranslations('Editor');
  const locale = useLocale();
  const [reconfigure, setReconfigure] = useState("");
  const tStudio = useTranslations('DesignStudio');

  const handleTopFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      window.dispatchEvent(new CustomEvent('STUDIO_EXTERNAL_UPLOAD_FILE', { detail: { file } }));
      e.target.value = '';
    }
  };

  // Lock mobile viewport strictly at top so studio toolbar can never slide up under site header
  useEffect(() => {
    const lockScroll = () => {
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
      const main = document.querySelector('main.flex-grow');
      if (main && (main.scrollTop !== 0 || main.scrollLeft !== 0)) {
        main.scrollTop = 0;
        main.scrollLeft = 0;
      }
    };
    lockScroll();
    window.addEventListener('scroll', lockScroll, { passive: true });
    window.addEventListener('resize', lockScroll);
    return () => {
      window.removeEventListener('scroll', lockScroll);
      window.removeEventListener('resize', lockScroll);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const seq = ++loadSeqRef.current;
    const isStale = () => controller.signal.aborted || seq !== loadSeqRef.current;

    const liveQs = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const initColor = liveQs?.get('color') ?? initialParamsRef.current.color;
    const initSize = liveQs?.get('size') ?? initialParamsRef.current.size;
    const initVariantId = liveQs?.get('variantId') ?? initialParamsRef.current.variantId;
    const initBrandId = liveQs?.get('brandId') ?? initialParamsRef.current.brandId;
    const initModelId = liveQs?.get('modelId') ?? initialParamsRef.current.modelId;
    const initDesignId = liveQs?.get('designId') ?? initialParamsRef.current.designId;
    const liveQtyRaw = liveQs?.get('quantity');
    const initQuantity = liveQtyRaw ? Math.max(1, parseInt(liveQtyRaw, 10) || 1) : initialParamsRef.current.quantity;

    async function loadProduct() {
      if (!db || !activeProductId) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      setProductData(null);
      setReconfigure("");

      // Fetch the editor code alongside product data, only after entering this route.
      void import('@/components/editor/FabricCanvas');

      try {
        const pDocRef = doc(db, 'products', activeProductId);
        const variantsPromise = getDocs(collection(db, 'products', activeProductId, 'variants')).catch(e => {
          console.warn("Could not fetch product variants subcollection:", e);
          return null;
        });
        const pDoc = await getDoc(pDocRef);
        if (isStale()) return;
        let data: any = pDoc.exists() ? pDoc.data() : null;
        let isDraftPreview = false;
        let isAdminTestCheckout = false;
        let preloadedVariants: any[] | null = null;

        if (data && (data.is_active === false || data.isActive === false || previewToken)) {
          // Unpublished drafts or Admin test links require explicit server-verified Admin preview authorization
          const headers: Record<string, string> = {};
          if (auth?.currentUser) {
            try {
              const idToken = await auth.currentUser.getIdToken();
              if (idToken) headers['Authorization'] = `Bearer ${idToken}`;
            } catch {}
          }
          const previewQuery = new URLSearchParams({ productId: activeProductId });
          if (previewToken) previewQuery.set('previewToken', previewToken);
          const previewRes = await fetch(`/api/products/draft-preview?${previewQuery.toString()}`, {
            headers,
            cache: 'no-store',
            signal: controller.signal,
          });
          if (isStale()) return;
          if (!previewRes.ok) {
            if (data.is_active === false || data.isActive === false) {
              setError(t('productNotFound'));
              setActiveProductId('');
              return;
            }
          } else {
            const previewJson = await previewRes.json();
            if (isStale()) return;
            data = previewJson.product || data;
            preloadedVariants = Array.isArray(previewJson.variants) ? previewJson.variants : null;
            isAdminTestCheckout = previewJson.isAdminTestCheckout === true;
            isDraftPreview = !isAdminTestCheckout;
          }
        } else if (data && data.variantStorageVersion === 2) {
          const geoQuery = new URLSearchParams({ productId: activeProductId });
          const geoRes = await fetch(`/api/phone-cases/variant-geometry?${geoQuery.toString()}`, {
            cache: 'no-store',
            signal: controller.signal,
          });
          if (isStale()) return;
          if (geoRes.ok) {
            const gJson = await geoRes.json();
            if (isStale()) return;
            if (gJson.product) data = gJson.product;
            if (Array.isArray(gJson.variants)) preloadedVariants = gJson.variants;
          }
        }
        if (isStale()) return;

        if (data) {

          if (data.print_template_revision) {
            const revision = data.print_template_revision;
            const revisionDoc = await getDoc(doc(pDoc.ref, "print_template_revisions", revision));
            const published = publishedTemplateSchema.parse(revisionDoc.data());
            const template = published.definition;
            if (published.revision !== revision || template.productId !== activeProductId || await templateRevision(template) !== revision) throw Error("revision");
            const config = templateConfig(template, revision), coordinateRevision = await templateRevision(config);
            const variants = (await getDocs(collection(pDoc.ref, "variants"))).docs
              .filter(v => template.variantIds.includes(v.id)).map(v => ({ ...v.data(), id: v.id } as Record<string, any>));
            const matches = (v: Record<string, any>) => [v.hex, v.color, v.colorName_ar, v.colorName_tr, v.colorName_en].some(c => c && c.toLowerCase() === initColor?.toLowerCase());
            const variant = initColor ? variants.find(matches) : variants[0];
            if (!variant) { setError(t("templateUnavailable")); return; }
            const faces = Object.fromEntries(template.faces.map(f => [f.id, f.mockup]));
            await Promise.all(template.faces.map(async f => {
              const image = new Image(); image.src = f.mockup; await image.decode();
              if (f.space === "FULL_MOCKUP_NATIVE" && (image.naturalWidth !== f.nativeWidth || image.naturalHeight !== f.nativeHeight)) throw Error("mockup");
            }));
            if (isStale()) return;
            const revisionKey = "draft_design_" + activeProductId + "@" + revision;
            const designId = initDesignId;
            let needsReview = false;
            if (designId) {
              const design = await getDoc(doc(db, "designs", designId));
              const raw = design.get("canvas_json");
              needsReview = design.get("product_id") !== activeProductId || !canUpdateSavedDesign(typeof raw === "string" ? JSON.parse(raw) : raw || {}, coordinateRevision);
            } else if (!localStorage.getItem(revisionKey) && sessionStorage.getItem("template-start:" + activeProductId) !== revision) {
              needsReview = Object.keys(localStorage).some(k => k === "draft_design_" + activeProductId || k.startsWith("draft_design_" + activeProductId + "@"));
            }
            if (isStale()) return;
            if (needsReview) { setReconfigure(revision); return; }
            const sizes = Array.from(new Set(variants.flatMap(v => Object.keys(v.sizes || {}).concat(v.size ? [v.size] : []))));
            setProductData({
              ...data, ...(template.mugMeta ? { mug_meta: template.mugMeta } : {}), id: activeProductId, config, customization_config: config, coordinateRevision, variant, variants,
              basePrice: data.base_price, faces, raw_images: [], colors: Array.from(new Set(variants.map(v => v.hex || v.color))),
              sizes, selectedColor: variant.hex || variant.color, selectedSize: initSize || sizes[0], initialQuantity: initQuantity
            });
            return;
          }
          // Get customization config from product document or fallback to category defaults
          const config = data.customization_config || getCustomizationConfig(data.category_id);

          // 1. Get raw product images array (from Admin Panel's unified ProductImageItem schema)
          const productImagesList = Array.isArray(data.images) ? data.images : [];

          // Canonical face normalizer to strictly merge 'left'/'left_shoulder' and 'right'/'right_shoulder'
          const canonicalFaceId = (face: string): string => {
            const f = (face || '').trim().toLowerCase();
            if (f === 'left' || f === 'left_side' || f === 'image_left' || f === 'left_sleeve' || f === 'left_shoulder') return 'left_shoulder';
            if (f === 'right' || f === 'right_side' || f === 'image_right' || f === 'right_sleeve' || f === 'right_shoulder') return 'right_shoulder';
            if (f === 'front' || f === 'front_face' || f === 'image_front') return 'front';
            if (f === 'back' || f === 'back_face' || f === 'image_back') return 'back';
            if (f === 'collar') return 'collar';
            if (f === 'other') return 'other';
            return f;
          };

          // Candidate canonical faces configured or available for this product
          const baseFaces = config.faces || {};
          const configuredCanonicalFaces = Object.keys(baseFaces).map(canonicalFaceId);

          const candidateFaces = Array.from(new Set([
            'front', 'back', 'right_shoulder', 'left_shoulder', 'collar', 'other',
            ...configuredCanonicalFaces,
            ...productImagesList.map((img: any) => canonicalFaceId(img.face))
          ])).filter(Boolean);

          const resolvedFaces: Record<string, string> = {};

          // Step 1: For each canonical face, prioritize BLANK mockups matching initColor, then any BLANK mockup
          candidateFaces.forEach(faceKey => {
            let matchingBlank = initColor
              ? productImagesList.find((img: any) =>
                img.type === 'blank' &&
                canonicalFaceId(img.face) === faceKey &&
                img.colorHex &&
                (img.colorHex.toLowerCase() === initColor.toLowerCase())
              )
              : null;

            if (!matchingBlank) {
              matchingBlank = productImagesList.find((img: any) =>
                img.type === 'blank' && canonicalFaceId(img.face) === faceKey
              );
            }

            if (matchingBlank && matchingBlank.url) {
              resolvedFaces[faceKey] = matchingBlank.url;
            }
          });

          // Step 2: Fetch and map all product variants
          let variantData: any = null;
          let allVariants: any[] = preloadedVariants || [];
          if (!preloadedVariants) {
            try {
              const variantsSnap = await variantsPromise;
              if (variantsSnap) {
                allVariants = variantsSnap.docs.map(vDoc => ({ id: vDoc.id, ...vDoc.data() }));
              }
            } catch (e) {
              console.warn("Could not fetch product variants subcollection:", e);
            }
          }

          if (selectedColor && allVariants.length > 0) {
            const matchingVariant = allVariants.find((vd: any) => (
              vd.color?.toLowerCase() === selectedColor.toLowerCase() ||
              vd.hex?.toLowerCase() === selectedColor.toLowerCase() ||
              vd.colorName_ar?.toLowerCase() === selectedColor.toLowerCase() ||
              vd.colorName_tr?.toLowerCase() === selectedColor.toLowerCase() ||
              vd.colorName_en?.toLowerCase() === selectedColor.toLowerCase()
            ));
            if (matchingVariant) {
              variantData = matchingVariant;
              if (variantData.base_images) {
                Object.keys(variantData.base_images).forEach(f => {
                  const cFace = canonicalFaceId(f);
                  if (!resolvedFaces[cFace] && variantData.base_images[f]) {
                    resolvedFaces[cFace] = variantData.base_images[f];
                  }
                });
              } else if (variantData.image_front && !resolvedFaces.front) {
                resolvedFaces.front = variantData.image_front;
                if (variantData.image_back && !resolvedFaces.back) {
                  resolvedFaces.back = variantData.image_back;
                }
              }
            }
          }

          // Step 3: Fallback to product's legacy base_images
          if (data.base_images) {
            Object.keys(data.base_images).forEach(f => {
              const cFace = canonicalFaceId(f);
              if (!resolvedFaces[cFace] && data.base_images[f]) {
                resolvedFaces[cFace] = data.base_images[f];
              }
            });
          }

          // Step 4: Absolute Fallback: use product media ONLY if front is missing
          if (!resolvedFaces.front) {
            const media = await getProductMedia(activeProductId);
            if (media.front) resolvedFaces.front = media.front;
            if (media.back) resolvedFaces.back = media.back || media.front;
            if (media.left && !resolvedFaces.left_shoulder) resolvedFaces.left_shoulder = media.left;
            if (media.right && !resolvedFaces.right_shoulder) resolvedFaces.right_shoulder = media.right;
          }

          // Clean up: strictly purge any redundant legacy 'left' or 'right' keys
          delete resolvedFaces['left'];
          delete resolvedFaces['right'];

          // For phone cases, strictly resolve Brand -> Model -> Variant & Dynamic Geometry (NO fallback fake rectangles)
          const resolvedEarlyFamily = resolveProductStudioProfile({
            ...data,
            config,
            category_id: data.category_id || data.category,
          }).family;

          if (resolvedEarlyFamily === 'phone_case') {
            let catalogBrands: PhoneBrandRecord[] = [];
            let catalogModels: PhoneModelRecord[] = [];
            try {
              const catRes = await fetch('/api/phone-catalog', {
                cache: 'no-store',
                signal: controller.signal,
              });
              if (isStale()) return;
              if (catRes.ok) {
                const catJson = await catRes.json();
                if (isStale()) return;
                catalogBrands = Array.isArray(catJson.brands) ? catJson.brands : [];
                catalogModels = Array.isArray(catJson.models) ? catJson.models : [];
              }
            } catch (e: any) {
              if (e?.name === 'AbortError' || isStale()) return;
              console.warn("Could not fetch phone catalog:", e);
            }

            // If loading a saved/shared designId, read its variant/revision metadata first
            let savedRef: {
              variantId?: string;
              brandId?: string;
              modelId?: string;
              maskId?: string;
              maskRevision?: string;
              calibrationRevision?: string;
            } | null = null;
            const designIdFromUrl = initDesignId;
            if (designIdFromUrl) {
              try {
                const dSnap = await getDoc(doc(db, 'designs', designIdFromUrl));
                if (isStale()) return;
                if (dSnap.exists()) {
                  const dData: any = dSnap.data();
                  const snapMeta = dData.phone_case_snapshot || (() => {
                    try {
                      const ps = typeof dData.production_snapshot === 'string' ? JSON.parse(dData.production_snapshot) : dData.production_snapshot;
                      return ps?.phone_case_snapshot || null;
                    } catch { return null; }
                  })();
                  savedRef = {
                    variantId: snapMeta?.variantId || dData.variant_id || undefined,
                    brandId: snapMeta?.brandId || dData.brand_id || undefined,
                    modelId: snapMeta?.modelId || dData.model_id || undefined,
                    maskId: snapMeta?.maskId || dData.mask_id || undefined,
                    maskRevision: snapMeta?.maskRevision || dData.mask_revision || undefined,
                    calibrationRevision: snapMeta?.calibrationRevision || dData.calibration_revision || undefined,
                  };
                }
              } catch {}
            }

            if (isStale()) return;

            const selection = resolvePhoneCaseVariantSelection({
              brands: catalogBrands,
              models: catalogModels,
              variants: allVariants as PhoneCaseVariantRecord[],
              requestedVariantId: initVariantId || savedRef?.variantId,
              requestedBrandId: initBrandId || savedRef?.brandId,
              requestedModelId: initModelId || savedRef?.modelId,
              requestedColor: initColor,
            });

            const activeVariant = selection.selectedVariant;
            const geometryResolution = resolvePhoneCaseVariantGeometry({
              product: {
                ...data,
                id: activeProductId,
                customization_config: config,
                raw_images: productImagesList,
              },
              variant: activeVariant,
              locale,
              expectedSavedRef: savedRef,
            });

            const modelColors = selection.modelVariants.map((v) => v.hex).filter(Boolean);
            const activeHex = activeVariant?.hex || modelColors[0] || initColor || '';
            const phoneFaces: Record<string, string> = {};
            const phoneFacesConfig: any = {};

            if (geometryResolution.ok) {
              phoneFaces.front = geometryResolution.blankImageUrl;
              phoneFacesConfig.front = {
                name: baseFaces.front?.name || 'FRONT',
                enabled: true,
                printArea: geometryResolution.printArea,
              };
            }

            const finalizedPhoneConfig: CustomizationConfig = geometryResolution.ok
              ? buildEffectivePhoneCaseCustomizationConfig(config, geometryResolution)
              : {
                  ...config,
                  faces: phoneFacesConfig,
                  phone_case_meta: data.phone_case_meta || config.phone_case_meta,
                };

            const computedCoordRev = globalThis.crypto?.subtle ? await templateRevision(finalizedPhoneConfig) : "";
            if (isStale()) return;

            setProductData({
              ...data,
              id: activeProductId,
              coordinateRevision: computedCoordRev,
              basePrice: Number(activeVariant?.price ?? data.base_price ?? 199),
              category_id: data.category_id,
              config: finalizedPhoneConfig,
              customization_config: finalizedPhoneConfig,
              variant: activeVariant,
              variants: allVariants,
              colors: modelColors.length > 0 ? modelColors : (activeHex ? [activeHex] : []),
              sizes: ['Standard'],
              selectedColor: activeHex,
              selectedSize: 'Standard',
              initialQuantity: initQuantity,
              faces: phoneFaces,
              raw_images: productImagesList,
              phoneCaseBrands: selection.availableBrands,
              phoneCaseAllModels: catalogModels,
              phoneCaseModels: selection.availableModels,
              selectedBrandId: selection.selectedBrandId,
              selectedModelId: selection.selectedModelId,
              activePhoneCaseVariant: activeVariant,
              activePhoneCaseGeometry: geometryResolution.ok ? geometryResolution : null,
              phoneCaseGeometryError: geometryResolution.ok ? null : geometryResolution.message,
              isDraftPreview,
              isAdminTestCheckout,
              adminTestToken: isAdminTestCheckout ? (previewToken || null) : null,
              previewToken: previewToken || null,
            });
            return;
          }

          if (resolvedEarlyFamily === 'mug' && resolvedFaces.front && !resolvedFaces.back) {
            resolvedFaces.back = resolvedFaces.front;
          }

          // 5. Resolve Image-Driven print area geometry for each resolved face
          const resolvedFacesConfig: any = {};
          const activeFaceKeys = Object.keys(resolvedFaces).filter(f => resolvedFaces[f]);

          activeFaceKeys.forEach(faceId => {
            const faceImageUrl = resolvedFaces[faceId];
            const baseFaceConfig = baseFaces[faceId] ||
              (faceId === 'left_shoulder' ? (baseFaces['left'] || baseFaces['left_shoulder']) : null) ||
              (faceId === 'right_shoulder' ? (baseFaces['right'] || baseFaces['right_shoulder']) : null);

            if (baseFaceConfig?.enabled === false) {
              return;
            }
            if (resolvedEarlyFamily === 'hat' && Array.isArray(config.allowedPlacements)) {
              const requiredPlacement = getHatPlacementForFace(faceId);
              if (requiredPlacement && !config.allowedPlacements.includes(requiredPlacement) && baseFaceConfig?.enabled !== true) {
                return;
              }
            }

            const effectivePrintArea = resolveImagePrintAreaGeometry({
              config,
              faceId,
              currentImage: faceImageUrl,
            });

            resolvedFacesConfig[faceId] = {
              name: baseFaceConfig?.name || faceId.toUpperCase(),
              enabled: baseFaceConfig?.enabled ?? true,
              printArea: effectivePrintArea,
            };
          });

          const finalizedConfig: CustomizationConfig = {
            ...config,
            faces: resolvedFacesConfig,
          };

          const studioProfile = resolveProductStudioProfile({
            ...data,
            config: finalizedConfig,
            category_id: data.category_id || data.category,
          });

          const variantSizeKeys = Array.from(
            new Set(
              allVariants.flatMap((v: any) =>
                v?.sizes && typeof v.sizes === 'object' ? Object.keys(v.sizes) : []
              )
            )
          ).filter(Boolean);
          const APPAREL_SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', '2XL', 'XXL', '3XL'];
          variantSizeKeys.sort((a, b) => {
            const ia = APPAREL_SIZE_ORDER.indexOf(a.toUpperCase());
            const ib = APPAREL_SIZE_ORDER.indexOf(b.toUpperCase());
            if (ia !== -1 && ib !== -1) return ia - ib;
            if (ia !== -1) return -1;
            if (ib !== -1) return 1;
            return a.localeCompare(b);
          });

          const derivedColors = (Array.isArray(data.colors) && data.colors.length > 0)
            ? data.colors
            : allVariants.map((v: any) => v.hex || v.color).filter(Boolean);

          const derivedSizes = (Array.isArray(data.sizes) && data.sizes.length > 0)
            ? data.sizes
            : (variantSizeKeys.length > 0 ? variantSizeKeys : studioProfile.defaultVariantSizes);

          const defaultSizeFallback = derivedSizes.includes(studioProfile.defaultSelectedSize)
            ? studioProfile.defaultSelectedSize
            : (derivedSizes[0] || studioProfile.defaultSelectedSize);

          // Validate incoming URL color & size against this product's REAL variants so switching
          // products never leaks a previous product's color (e.g. #000000 onto a #ffffff-only Hat/Mug)
          // or size (e.g. 11oz onto a T-shirt).
          const resolvedColorList = derivedColors.length > 0 ? derivedColors : ['white', 'black', 'navy', '#DC2626', '#4B5563'];
          const matchedColorVariant = selectedColor && allVariants.length > 0
            ? allVariants.find((v: any) => isColorMatch(selectedColor, v))
            : null;
          const colorMatchesProduct = Boolean(
            selectedColor && (
              matchedColorVariant ||
              resolvedColorList.some((c: string) => c.trim().toLowerCase() === selectedColor.trim().toLowerCase())
            )
          );
          const firstInStockVariant = allVariants.find((v: any) => {
            if (v?.sizes && typeof v.sizes === 'object' && Object.keys(v.sizes).length > 0) {
              return Object.values(v.sizes).some((q: any) => Number(q) > 0);
            }
            return Number(v?.stock ?? 0) > 0;
          }) || allVariants[0] || null;

          const effectiveSelectedColor = colorMatchesProduct
            ? (matchedColorVariant?.hex || matchedColorVariant?.color || initColor!)
            : (firstInStockVariant?.hex || firstInStockVariant?.color || resolvedColorList[0] || 'white');

          const activeColorVariant = allVariants.find((v: any) => isColorMatch(effectiveSelectedColor, v)) || firstInStockVariant;
          const activeVariantSizes = activeColorVariant?.sizes && typeof activeColorVariant.sizes === 'object'
            ? Object.keys(activeColorVariant.sizes).filter(Boolean)
            : derivedSizes;
          const matchedSizeEntry = initSize && activeColorVariant?.sizes
            ? getStockAndKeyForSize(activeColorVariant.sizes, initSize)
            : null;
          const matchedDerivedSize = initSize
            ? derivedSizes.find((s: string) => areSizesEquivalent(s, initSize))
            : undefined;
          const firstInStockSizeForVariant = activeVariantSizes.find((s: string) => {
            if (activeColorVariant?.sizes && typeof activeColorVariant.sizes === 'object') {
              return Number(activeColorVariant.sizes[s] ?? 0) > 0;
            }
            return true;
          });
          const effectiveSelectedSize =
            matchedSizeEntry?.key ||
            matchedDerivedSize ||
            firstInStockSizeForVariant ||
            defaultSizeFallback;

          const nonPhoneRev = globalThis.crypto?.subtle ? await templateRevision(config) : "";
          if (isStale()) return;

          setProductData({
            ...data,
            id: activeProductId,
            coordinateRevision: nonPhoneRev,
            basePrice: data.base_price || 250,
            category_id: data.category_id,
            config: finalizedConfig,
            variant: activeColorVariant || variantData,
            variants: allVariants,
            colors: resolvedColorList,
            sizes: derivedSizes,
            selectedColor: effectiveSelectedColor,
            selectedSize: effectiveSelectedSize,
            initialQuantity: initQuantity,
            faces: resolvedFaces,
            raw_images: productImagesList,
            isDraftPreview,
            isAdminTestCheckout,
            adminTestToken: isAdminTestCheckout ? (previewToken || null) : null,
            previewToken: previewToken || null,
          });
        } else {
          // Handle invalid product ID
          console.error("Product not found");
          setError(t('productNotFound'));
          setActiveProductId(''); // Revert to empty state to show selector
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || isStale()) return;
        console.error("Failed to load product for editor", err);
        setError(t('errorLoadingProduct'));
      } finally {
        if (!isStale()) {
          setLoading(false);
        }
      }
    }

    loadProduct();
    return () => {
      controller.abort();
    };
  }, [activeProductId, previewToken, designIdParam, locale]);

  const handleSelectProduct = (id: string) => {
    setError(null);
    if (id.includes('?')) {
      const [baseId, queryStr] = id.split('?');
      router.push(`/design-studio/${baseId}?${queryStr}`);
      return;
    }
    router.push(`/design-studio/${id}`);
  };

  return (
    <div className="studio-page-shell h-full max-h-full flex-1 min-h-0 flex flex-col bg-[var(--color-background)] pt-0 sm:pt-1 pb-0.5 sm:pb-2 ps-1 sm:ps-2 lg:ps-16 pe-1 sm:pe-3 lg:pe-4 overflow-hidden w-full max-w-full">
      {/* Design Studio Layout Optimizations: Zero Top Padding, Locked Viewport & Short-Landscape Workspace Mode */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            html, body {
              overflow: hidden !important;
              height: 100% !important;
              height: 100dvh !important;
              max-height: 100dvh !important;
              position: fixed !important;
              width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            main.flex-grow {
              box-sizing: border-box !important;
              position: fixed !important;
              inset: 0 !important;
              top: 0 !important;
              bottom: 0 !important;
              left: 0 !important;
              right: 0 !important;
              width: 100vw !important;
              max-width: 100vw !important;
              height: 100dvh !important;
              max-height: 100dvh !important;
              padding-top: 48px !important;
              padding-bottom: 0 !important;
              margin: 0 !important;
              overflow: hidden !important;
              z-index: 20 !important;
            }
            @media (min-width: 1024px) {
              main.flex-grow {
                padding-top: 0 !important;
                padding-bottom: 0 !important;
              }
            }
            body.studio-drawer-open header.studio-mobile-header {
              transform: translateY(-150%) !important;
              opacity: 0 !important;
              pointer-events: none !important;
              transition: all 0.3s ease-in-out !important;
            }
            body.studio-drawer-open main.flex-grow {
              z-index: 60 !important;
            }
            .studio-workspace-container {
              padding-top: 0 !important;
            }
            footer, .site-footer, #footer {
              display: none !important;
            }

            /* =================================================================== */
            /* SHORT-LANDSCAPE MOBILE MODE (Phones rotated horizontally <=500px H) */
            /* Moves bottom tool nav to start-side rail, merges top bars, collapses */
            /* decorative chrome, respects safe-area-insets & LTR/RTL logical axes */
            /* =================================================================== */
            @media (orientation: landscape) and (max-height: 500px) and (max-width: 1023.98px) {
              header.studio-mobile-header {
                display: none !important;
              }
              main.flex-grow {
                padding-top: env(safe-area-inset-top, 0px) !important;
                padding-bottom: 0 !important;
              }
              .studio-page-shell {
                padding-top: 0 !important;
                padding-bottom: 0 !important;
                padding-inline-start: 0 !important;
                padding-inline-end: 0 !important;
              }
              .studio-page-inner {
                padding-inline: 0 !important;
                gap: 0 !important;
              }
              .studio-workspace-container {
                border-radius: 0 !important;
                border-width: 0 !important;
                box-shadow: none !important;
              }
              /* Reserve space for start-side tool rail (64px) & slim sticky cart bar (50px) */
              section.canvas-grid {
                padding-bottom: calc(50px + env(safe-area-inset-bottom, 0px)) !important;
                padding-inline-start: calc(64px + env(safe-area-inset-left, 0px)) !important;
                padding-inline-end: env(safe-area-inset-right, 0px) !important;
              }
              [dir="rtl"] section.canvas-grid {
                padding-inline-start: calc(64px + env(safe-area-inset-right, 0px)) !important;
                padding-inline-end: env(safe-area-inset-left, 0px) !important;
              }
              [dir="rtl"] [data-testid="mobile-bottom-nav"] {
                inset-inline-start: env(safe-area-inset-right, 0px) !important;
              }
              [dir="rtl"] .studio-mobile-drawer-sheet {
                inset-inline-start: calc(64px + env(safe-area-inset-right, 0px)) !important;
              }
              /* Merge Top Canvas Controls + Placements Sub-Bar into a single compact scrollable row */
              .studio-top-bars-container {
                flex-direction: row !important;
                align-items: center !important;
                flex-wrap: nowrap !important;
                overflow-x: auto !important;
                border-bottom: 1px solid rgba(226, 232, 240, 0.85) !important;
                background: rgba(255, 255, 255, 0.96) !important;
                min-height: 46px !important;
                max-height: 48px !important;
                gap: 4px !important;
                padding-inline: 6px !important;
              }
              .studio-top-controls-bar,
              .studio-placements-subbar {
                border-bottom: 0 !important;
                box-shadow: none !important;
                background: transparent !important;
                padding-top: 1px !important;
                padding-bottom: 1px !important;
                padding-inline: 2px !important;
                min-height: 44px !important;
                flex-wrap: nowrap !important;
                width: auto !important;
                flex-shrink: 0 !important;
              }
              .studio-placements-subbar {
                flex: 1 0 auto !important;
                border-inline-start: 1px solid rgba(226, 232, 240, 0.9) !important;
                padding-inline-start: 6px !important;
              }
              /* Hide decorative typewriter hint banner in short landscape */
              .studio-hint-banner-wrap {
                display: none !important;
              }
              /* Allow vertical scrolling on stage container only if extra bars (e.g. Mug + inline toolbar) need it */
              .studio-canvas-scroll-container {
                overflow-y: auto !important;
                overflow-x: hidden !important;
                padding-top: 2px !important;
                padding-bottom: 2px !important;
              }
              .studio-mockup-stage-box {
                padding-top: 2px !important;
                padding-bottom: 2px !important;
                padding-inline: 4px !important;
              }
              /* Compact Mug bars in short landscape while preserving >=44px touch targets */
              .studio-mug-controls-bar {
                padding-top: 1px !important;
                padding-bottom: 1px !important;
                padding-inline: 6px !important;
              }
              .studio-mug-quick-bar {
                padding-top: 1px !important;
                padding-bottom: 1px !important;
                padding-inline: 6px !important;
                flex-wrap: nowrap !important;
                overflow-x: auto !important;
              }
              /* Compact bottom Zoom + Face Switcher strip */
              [data-testid="canvas-bottom-controls"] {
                padding-top: 1px !important;
                padding-bottom: 2px !important;
                padding-inline: 6px !important;
                gap: 2px !important;
              }
              [data-testid="canvas-bottom-controls"] > div {
                flex-wrap: nowrap !important;
                overflow-x: auto !important;
                justify-content: space-between !important;
              }
              /* Start-Side Vertical Navigation Rail (LTR=Left, RTL=Right via inset-inline-start) */
              [data-testid="mobile-bottom-nav"] {
                top: env(safe-area-inset-top, 0px) !important;
                bottom: calc(50px + env(safe-area-inset-bottom, 0px)) !important;
                inset-inline-start: env(safe-area-inset-left, 0px) !important;
                inset-inline-end: auto !important;
                width: 64px !important;
                height: auto !important;
                flex-direction: column !important;
                justify-content: space-evenly !important;
                align-items: stretch !important;
                overflow-y: auto !important;
                padding: 4px 3px !important;
                gap: 2px !important;
                border-top: 0 !important;
                border-inline-end: 1px solid rgba(226, 232, 240, 0.95) !important;
              }
              [data-testid="mobile-bottom-nav"] > button {
                flex: 0 0 auto !important;
                min-height: 44px !important;
                min-width: 44px !important;
                padding: 2px !important;
              }
              /* MobileTextToolbar sits cleanly above sticky order bar */
              .studio-mobile-text-toolbar-dock {
                bottom: calc(50px + env(safe-area-inset-bottom, 0px)) !important;
                inset-inline-start: env(safe-area-inset-left, 0px) !important;
                inset-inline-end: env(safe-area-inset-right, 0px) !important;
                height: 48px !important;
              }
              /* Slim bottom Sticky Order & Price Bar respecting safe-area-insets */
              [data-testid="mobile-sticky-order-bar"] {
                min-height: 50px !important;
                height: calc(50px + env(safe-area-inset-bottom, 0px)) !important;
                padding-inline-start: max(0.75rem, env(safe-area-inset-left, 0px)) !important;
                padding-inline-end: max(0.75rem, env(safe-area-inset-right, 0px)) !important;
              }
              /* Side Drawer for Grafikler / Katmanlar / Metin in Landscape: full usable height next to tool rail */
              .studio-mobile-drawer-sheet,
              [data-testid="mobile-mug-text-drawer"],
              [data-testid="mobile-mug-graphics-drawer"],
              [data-testid="mobile-mug-layers-drawer"],
              [data-testid="mobile-mug-placement-drawer"],
              [data-testid="mobile-mug-controls-drawer"],
              [data-testid="mobile-mug-upload-drawer"] {
                top: env(safe-area-inset-top, 0px) !important;
                bottom: calc(50px + env(safe-area-inset-bottom, 0px)) !important;
                inset-inline-start: calc(64px + env(safe-area-inset-left, 0px)) !important;
                inset-inline-end: auto !important;
                width: min(380px, calc(100vw - 64px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px))) !important;
                height: auto !important;
                max-height: none !important;
                border-radius: 0 !important;
                border-top: 0 !important;
                border-inline-end: 1px solid rgba(226, 232, 240, 0.95) !important;
                z-index: 105 !important;
                box-shadow: 10px 0 25px -5px rgba(0, 0, 0, 0.15) !important;
              }
              /* Hide top grab handle pill in landscape side-docked drawers */
              [data-testid="mobile-mug-text-drawer"] > button:first-child,
              [data-testid="mobile-mug-graphics-drawer"] > div:first-child,
              [data-testid="mobile-mug-layers-drawer"] > div:first-child,
              [data-testid="mobile-mug-placement-drawer"] > div:first-child,
              [data-testid="mobile-mug-controls-drawer"] > div:first-child,
              [data-testid="mobile-mug-upload-drawer"] > div:first-child {
                display: none !important;
              }
              .studio-mobile-drawer-header {
                padding: 8px 12px !important;
              }
              [data-testid="studio-toast"] {
                top: calc(10px + env(safe-area-inset-top, 0px)) !important;
                bottom: auto !important;
              }
            }
          `
        }}
      />

      <div className="studio-page-inner w-full max-w-[1920px] mx-auto px-1 sm:px-2 lg:px-4 flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
        {/* Error Message */}
        {error && (
          <div className="bg-red-50 text-red-600 p-4 rounded-xl text-center border border-red-100 font-medium mx-2 md:mx-0 shrink-0">
            {error}
          </div>
        )}

        {/* Main Content Area */}
        {loading ? (
          <div className="h-full flex-1 min-h-[500px] flex flex-col items-center justify-center bg-white rounded-3xl shadow-sm border border-border/50">
            <Loader2 className="w-12 h-12 animate-spin text-[var(--color-primary)] mb-4" />
            <p className="font-bold text-gray-500">{t('initializingCanvas')}</p>
          </div>
        ) : reconfigure ? (
          <section className="m-auto space-y-4 p-6"><p>{t("templateChanged")}</p>
            <button type="button" className="min-h-11 rounded border px-4" onClick={() => {
              sessionStorage.setItem("template-start:" + activeProductId, reconfigure);
              const url = new URL(location.href); url.searchParams.delete("designId"); url.searchParams.delete("mode"); location.assign(url);
            }}>{t("templateRestart")}</button></section>
        ) : !activeProductId || !productData ? (
          <div className="p-4 md:p-0 flex-1 overflow-y-auto custom-scrollbar">
            <ProductSelector onSelectProduct={handleSelectProduct} />
          </div>
        ) : (
          <div className="h-full flex-1 min-h-0 flex flex-col animate-in fade-in slide-in-from-bottom-4 duration-500 overflow-hidden">
            <FabricCanvas
              key={activeProductId}
              productId={activeProductId}
              basePrice={productData.basePrice}
              productFaces={productData.faces}
              productData={productData}
              initialColor={productData.selectedColor}
              initialSize={productData.selectedSize}
              initialQuantity={productData.initialQuantity}
              onChangeProduct={() => {
                setActiveProductId('');
                setProductData(null);
                router.replace('/design-studio');
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
