"use client";

import React, { useEffect, useRef, useState } from 'react';
import { ImageOff, Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface PreviewableAsset {
  id?: string;
  url?: string;
  previewUrl?: string;
  preview_url?: string;
  thumbnailUrl?: string;
  thumbnail_url?: string;
  watermarkedUrl?: string;
  name?: string;
  price?: number;
  mimeType?: string;
  mime_type?: string;
  contentType?: string;
  format?: string;
  fileFormat?: string;
  extension?: string;
  requiresLicense?: boolean;
  isProtected?: boolean;
  privateAsset?: boolean;
}

export type AssetFileFormat = 'SVG' | 'PNG' | 'JPG' | 'WEBP' | null;

const SAFE_URL_RE = /^(https?:\/\/|\/|data:image\/)/i;

/**
 * Determines the actual file format of a design asset from trusted metadata first,
 * falling back to its URL data-URI or pathname extension. Returns null when uncertain.
 */
export function detectAssetFileFormat(asset: PreviewableAsset): AssetFileFormat {
  const rawMeta = [
    asset.mimeType,
    asset.mime_type,
    asset.contentType,
    asset.format,
    asset.fileFormat,
    asset.extension,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim().toLowerCase().replace(/^\./, ''));

  for (const val of rawMeta) {
    if (val === 'svg' || val === 'image/svg+xml' || val.includes('svg+xml')) return 'SVG';
    if (val === 'png' || val === 'image/png') return 'PNG';
    if (val === 'jpg' || val === 'jpeg' || val === 'image/jpeg' || val === 'image/jpg') return 'JPG';
    if (val === 'webp' || val === 'image/webp') return 'WEBP';
  }

  const candidateUrl = (asset.url || asset.previewUrl || asset.thumbnailUrl || '').trim();
  if (!candidateUrl) return null;

  if (/^data:image\/svg\+xml/i.test(candidateUrl)) return 'SVG';
  if (/^data:image\/png/i.test(candidateUrl)) return 'PNG';
  if (/^data:image\/jpe?g/i.test(candidateUrl)) return 'JPG';
  if (/^data:image\/webp/i.test(candidateUrl)) return 'WEBP';

  const cleanPath = candidateUrl.split('#')[0].split('?')[0].toLowerCase();
  if (cleanPath.endsWith('.svg')) return 'SVG';
  if (cleanPath.endsWith('.png')) return 'PNG';
  if (cleanPath.endsWith('.jpg') || cleanPath.endsWith('.jpeg')) return 'JPG';
  if (cleanPath.endsWith('.webp')) return 'WEBP';

  return null;
}

/**
 * Resolves a safe, lightweight preview URL for library stickers & assets.
 * Never exposes unauthorized high-resolution paid originals when a preview
 * variant exists or when a Cloudinary transform can downscale paid previews.
 */
export function resolveAssetPreviewUrl(asset: PreviewableAsset): {
  src: string | null;
  blockedHighRes: boolean;
} {
  const dedicatedPreview =
    asset.previewUrl ||
    asset.preview_url ||
    asset.thumbnailUrl ||
    asset.thumbnail_url ||
    asset.watermarkedUrl;

  if (typeof dedicatedPreview === 'string' && SAFE_URL_RE.test(dedicatedPreview.trim())) {
    return { src: dedicatedPreview.trim(), blockedHighRes: false };
  }

  const isPaid = typeof asset.price === 'number' && asset.price > 0;
  if (isPaid && (asset.requiresLicense || asset.isProtected || asset.privateAsset)) {
    return { src: null, blockedHighRes: true };
  }

  const rawUrl = typeof asset.url === 'string' ? asset.url.trim() : '';
  if (!rawUrl || !SAFE_URL_RE.test(rawUrl)) {
    return { src: null, blockedHighRes: false };
  }

  // For paid Cloudinary assets lacking an explicit previewUrl, request a low-res preview transform.
  if (isPaid && /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(rawUrl)) {
    const marker = '/image/upload/';
    const idx = rawUrl.indexOf(marker);
    if (idx !== -1) {
      const rest = rawUrl.slice(idx + marker.length);
      if (!rest.startsWith('c_limit,w_240')) {
        return {
          src: `${rawUrl.slice(0, idx + marker.length)}c_limit,w_240,h_240,q_auto:low,f_auto/${rest}`,
          blockedHighRes: false,
        };
      }
    }
  }

  return { src: rawUrl, blockedHighRes: false };
}

interface AssetPreviewImageProps {
  asset: PreviewableAsset;
  alt: string;
  className?: string;
  errorLabel?: string;
  protectedLabel?: string;
  eager?: boolean;
}

export default function AssetPreviewImage({
  asset,
  alt,
  className,
  errorLabel = 'Image failed',
  protectedLabel = 'Preview',
  eager = true,
}: AssetPreviewImageProps) {
  const { src, blockedHighRes } = resolveAssetPreviewUrl(asset);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(src ? 'loading' : 'error');

  useEffect(() => {
    if (!src) {
      setStatus('error');
      return;
    }
    const el = imgRef.current;
    if (el && el.complete) {
      setStatus(el.naturalWidth > 0 ? 'loaded' : 'error');
    } else {
      setStatus('loading');
    }
  }, [src]);

  if (blockedHighRes) {
    return (
      <div
        data-img-status="protected"
        className="w-full h-full flex flex-col items-center justify-center gap-1 text-amber-700 bg-amber-50/70 rounded-lg p-1 text-center"
      >
        <Lock size={16} className="shrink-0" />
        <span className="text-[9px] font-bold leading-tight truncate max-w-full">
          {protectedLabel}
        </span>
      </div>
    );
  }

  if (!src || status === 'error') {
    return (
      <div
        data-img-status="error"
        className="w-full h-full flex flex-col items-center justify-center gap-1 text-slate-400 bg-slate-100/80 rounded-lg p-1 text-center"
        title={errorLabel}
      >
        <ImageOff size={16} className="shrink-0 text-slate-400" />
        <span className="text-[9px] font-semibold leading-tight line-clamp-2 text-slate-500">
          {alt || errorLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center" data-img-status={status}>
      {status === 'loading' && (
        <div
          aria-hidden="true"
          className="absolute inset-1 rounded-lg bg-slate-200/75 animate-pulse"
        />
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={(e) => {
          setStatus(e.currentTarget.naturalWidth > 0 ? 'loaded' : 'error');
        }}
        onError={() => {
          setStatus('error');
        }}
        className={cn(
          'transition-opacity duration-200',
          status === 'loaded' ? 'opacity-100' : 'opacity-0',
          className
        )}
      />
    </div>
  );
}
