"use client";

import React, { useRef, useEffect } from 'react';
import {
  X,
  Upload,
  Camera,
  Image as ImageIcon,
  FolderOpen,
  Trash2,
  AlertTriangle,
  RotateCw,
  FileCheck,
  CheckCircle2,
  Loader2,
  Cloud,
  Layers,
  Sparkles
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { UserUploadItem } from './UserMediaSidebar';

export interface MobileMugUploadDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadFile: (file: File) => void;
  isUploading?: boolean;
  uploadProgress?: number;
  uploadingFileName?: string;
  uploadingFileSize?: number;
  userUploads: UserUploadItem[];
  onSelectUpload: (item: UserUploadItem) => void;
  onDeleteUpload?: (id: string) => void;
  failedUploads?: Record<string, { file: File; name: string; error: string }>;
  onRetryFailedUpload?: (objectId: string) => void;
  onDismissFailedUpload?: (objectId: string) => void;
  locale?: string;
  maxFileSizeMb?: number;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export function MobileMugUploadDrawer({
  isOpen,
  onClose,
  onUploadFile,
  isUploading = false,
  uploadProgress = 0,
  uploadingFileName,
  uploadingFileSize,
  userUploads,
  onSelectUpload,
  onDeleteUpload,
  failedUploads = {},
  onRetryFailedUpload,
  onDismissFailedUpload,
  locale = 'tr',
  maxFileSizeMb = 10,
  triggerRef
}: MobileMugUploadDrawerProps) {
  const isRtl = locale === 'ar';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Handle ESC key to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        triggerRef?.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, triggerRef]);

  // Return focus on close
  const handleClose = () => {
    onClose();
    triggerRef?.current?.focus();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = '';
    }
  };

  if (!isOpen) return null;

  const failedItems = Object.entries(failedUploads);

  return (
    <>
      {/* Backdrop Overlay */}
      <div
        onClick={handleClose}
        data-testid="mobile-upload-backdrop"
        className="lg:hidden fixed inset-0 z-[105] bg-black/55 backdrop-blur-xs transition-opacity duration-200"
      />

      {/* Modern Bottom Sheet Drawer (Scene 04) */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={locale === 'tr' ? 'Dosya Yükle' : locale === 'en' ? 'Upload Artwork' : 'رفع ملف'}
        data-testid="mobile-mug-upload-drawer"
        className={cn(
          "lg:hidden fixed inset-x-0 bottom-[calc(3.5rem+3.5rem+env(safe-area-inset-bottom,0px))]",
          "h-[min(66dvh,calc(100dvh-7rem-env(safe-area-inset-bottom,0px)-3.5rem))]",
          "max-h-[min(66dvh,calc(100dvh-7rem-env(safe-area-inset-bottom,0px)-3.5rem))]",
          "rounded-t-3xl shadow-2xl border-t border-slate-200 flex flex-col overflow-hidden z-[110] bg-white animate-in slide-in-from-bottom duration-200"
        )}
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        {/* Hidden inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={handleFileChange}
          className="hidden"
          data-testid="mobile-mug-file-input"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
          data-testid="mobile-mug-camera-input"
        />

        {/* Top Grab Handle Pill */}
        <div className="w-12 h-1.5 bg-slate-300 rounded-full mx-auto my-2 shrink-0 cursor-grab" />

        {/* Drawer Header (Icon + Title + Subtitle + Close Button) */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-2.5 border-b border-slate-100 bg-white shrink-0 select-none">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <Upload size={16} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 font-heading">
                {locale === 'tr' ? 'Tasarım Yükle' : locale === 'en' ? 'Upload Artwork' : 'رفع ملف'}
              </h3>
              <p className="text-[10.5px] text-slate-500">
                {locale === 'tr'
                  ? 'Kendi logonuzu veya görselinizi tasarıma ekleyin'
                  : locale === 'en'
                  ? 'Add your custom artwork to the design'
                  : 'أضف صورك الخاصة وشعاراتك إلى التصميم'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="mobile-upload-drawer-close"
            onClick={handleClose}
            aria-label={locale === 'tr' ? 'Kapat' : locale === 'en' ? 'Close' : 'إغلاق'}
            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Drawer Body (Scrollable) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-4 custom-scrollbar">
          {/* Action Row: Dropzone on Left + Quick Actions on Right (Scene 04 Layout) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Dashed Upload Dropzone Box */}
            <div
              role="button"
              tabIndex={0}
              data-testid="mobile-upload-dropzone"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className="p-4 rounded-2xl border-2 border-dashed border-purple-300 hover:border-purple-500 bg-purple-50/30 hover:bg-purple-50/60 transition cursor-pointer flex flex-col items-center justify-center gap-2 text-center group active:scale-[0.98]"
            >
              <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center group-hover:scale-105 transition shadow-xs">
                {isUploading ? <Loader2 size={20} className="animate-spin" /> : <Cloud size={20} />}
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-black text-slate-800">
                  {locale === 'tr'
                    ? 'Dosya seçin veya buraya bırakın'
                    : locale === 'en'
                    ? 'Choose a file or drop here'
                    : 'اختر ملفًا أو اسحبه هنا'}
                </span>
                <span className="text-[10px] text-slate-500 font-medium">
                  PNG, JPG, WEBP, SVG ({locale === 'tr' ? `Maks ${maxFileSizeMb} MB` : locale === 'en' ? `Max ${maxFileSizeMb} MB` : `حتى ${maxFileSizeMb} ميجابايت`})
                </span>
              </div>
            </div>

            {/* Quick Action Buttons (Cihazdan Seç + Fotoğraf Çek) */}
            <div className="flex flex-col gap-2 justify-center">
              <button
                type="button"
                data-testid="mobile-upload-choose-device-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm shadow-purple-500/20 transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <ImageIcon size={16} />
                <span>
                  {locale === 'tr' ? 'Cihazdan Seç' : locale === 'en' ? 'Choose from Device' : 'اختيار من الجهاز'}
                </span>
              </button>

              <button
                type="button"
                data-testid="mobile-upload-take-photo-btn"
                onClick={() => cameraInputRef.current?.click()}
                disabled={isUploading}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <Camera size={16} className="text-purple-600" />
                <span>
                  {locale === 'tr' ? 'Fotoğraf Çek' : locale === 'en' ? 'Take Photo' : 'التقاط صورة'}
                </span>
              </button>
            </div>
          </div>

          {/* Active Uploading Status Bar (Scene 04 Progress Pill) */}
          {isUploading && (
            <div
              data-testid="mobile-upload-progress-card"
              className="p-3 bg-purple-50 border border-purple-200 rounded-2xl flex items-center gap-3 animate-in fade-in duration-200"
            >
              <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Loader2 size={16} className="animate-spin" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-1">
                  <span className="truncate">{uploadingFileName || (locale === 'tr' ? 'Görsel yükleniyor...' : locale === 'en' ? 'Uploading artwork...' : 'جاري رفع الصورة...')}</span>
                  <span className="text-purple-700 font-mono text-[11px] shrink-0">
                    {uploadProgress > 0 ? `${uploadProgress}%` : (locale === 'tr' ? 'İşleniyor...' : locale === 'en' ? 'Processing...' : 'جاري المعالجة...')}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-purple-200/60 rounded-full overflow-hidden relative">
                  {uploadProgress > 0 ? (
                    <div
                      className="h-full bg-purple-600 rounded-full transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(5, uploadProgress))}%` }}
                    />
                  ) : (
                    <div className="h-full w-1/2 bg-purple-600 rounded-full animate-[indeterminate_1.5s_infinite_linear]" />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Failed Uploads Alert & Recovery (Section 3 Integration) */}
          {failedItems.length > 0 && (
            <div
              data-testid="mobile-failed-uploads-card"
              className="p-3 bg-red-50 border border-red-200 rounded-2xl space-y-2 animate-in fade-in duration-200"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-red-800">
                <AlertTriangle size={15} className="text-red-600 shrink-0" />
                <span>
                  {locale === 'tr'
                    ? 'Görsel yüklenemedi veya doğrulanamadı. Yerel önizleme korundu.'
                    : locale === 'en'
                    ? 'Artwork could not be uploaded or verified. Local preview preserved.'
                    : 'تعذر رفع الصورة أو التحقق من الرابط. تم الاحتفاظ بالمعاينة المحلية.'}
                </span>
              </div>
              <div className="space-y-1.5">
                {failedItems.map(([objId, item]) => (
                  <div
                    key={objId}
                    className="flex items-center justify-between gap-2 p-2 bg-white rounded-xl border border-red-200/80 text-xs"
                  >
                    <span className="truncate font-semibold text-slate-800 max-w-[160px]">{item.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onRetryFailedUpload && (
                        <button
                          type="button"
                          data-testid={`retry-upload-${objId}`}
                          onClick={() => onRetryFailedUpload(objId)}
                          disabled={isUploading}
                          className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] flex items-center gap-1 transition active:scale-95 cursor-pointer disabled:opacity-50"
                        >
                          <RotateCw size={11} className={isUploading ? "animate-spin" : ""} />
                          <span>{locale === 'tr' ? 'Tekrar Dene' : locale === 'en' ? 'Retry' : 'إعادة المحاولة'}</span>
                        </button>
                      )}
                      {onDismissFailedUpload && (
                        <button
                          type="button"
                          onClick={() => onDismissFailedUpload(objId)}
                          className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Previously Uploaded Files (Scene 04 My Uploads Row) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <FolderOpen size={14} className="text-purple-600" />
                <span>
                  {locale === 'tr'
                    ? `Yüklediğim Dosyalar (${userUploads.length})`
                    : locale === 'en'
                    ? `My Uploads (${userUploads.length})`
                    : `ملفاتي المرفوعة (${userUploads.length})`}
                </span>
              </span>
            </div>

            {userUploads.length === 0 ? (
              <div className="text-center py-6 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <ImageIcon size={24} className="mx-auto text-slate-300 mb-1" />
                <p className="text-xs text-slate-400 font-medium">
                  {locale === 'tr'
                    ? 'Henüz yüklenmiş tasarım yok'
                    : locale === 'en'
                    ? 'No uploaded artwork yet'
                    : 'لا توجد تصاميم مرفوعة بعد'}
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {userUploads.map((up) => (
                  <div
                    key={up.id}
                    role="button"
                    tabIndex={0}
                    data-testid="user-upload-item"
                    title={up.name}
                    onClick={() => onSelectUpload(up)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectUpload(up);
                      }
                    }}
                    className="relative group bg-slate-50 hover:bg-white border border-slate-200 hover:border-purple-400 rounded-2xl p-1.5 cursor-pointer w-20 h-20 shrink-0 flex items-center justify-center overflow-hidden transition active:scale-95 shadow-xs"
                  >
                    <img
                      src={up.url}
                      alt={up.name || 'Upload'}
                      className="w-full h-full object-contain pointer-events-none group-hover:scale-105 transition"
                    />
                    {onDeleteUpload && (
                      <button
                        type="button"
                        aria-label="Delete"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteUpload(up.id);
                        }}
                        className="absolute top-1 end-1 p-1 rounded-md bg-black/60 hover:bg-red-600 text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Technical Specifications (3 Mini Cards from Scene 04) */}
          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100">
            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80 flex flex-col items-center text-center gap-1">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                {locale === 'tr' ? 'Formatlar' : locale === 'en' ? 'Formats' : 'الصيغ'}
              </span>
              <span className="text-[11px] font-bold text-slate-800">PNG, JPG, WEBP, SVG</span>
            </div>

            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80 flex flex-col items-center text-center gap-1">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                {locale === 'tr' ? 'Maks Boyut' : locale === 'en' ? 'Max Size' : 'أقصى حجم'}
              </span>
              <span className="text-[11px] font-bold text-slate-800">{maxFileSizeMb} MB</span>
            </div>

            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200/80 flex flex-col items-center text-center gap-1">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                {locale === 'tr' ? 'Çözünürlük' : locale === 'en' ? 'Resolution' : 'الدقة'}
              </span>
              <span className="text-[11px] font-bold text-slate-800">300 DPI</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
