import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { NextIntlClientProvider } from "next-intl";
import StorePreview from "../../src/components/matching/BundlePieceThumbnailBrowser";
import AdminPreview, { OrderPiecePreviewModal } from "../../kenditasarl-admin/src/components/OrderPiecePreview";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import tr from "../../messages/tr.json";

const MESSAGES = { ar, en, tr };
const root = createRoot(document.querySelector("main"));

window.mountStorePreview = function mountStorePreview(item, opts = {}) {
  const locale = opts.locale || "ar";
  const dir = locale === "ar" ? "rtl" : "ltr";
  document.documentElement.lang = locale;
  document.documentElement.dir = dir;
  flushSync(() => root.render(null));
  flushSync(() => {
    root.render(
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="UTC">
        <div
          dir={dir}
          className="p-6 bg-slate-100 min-h-screen flex flex-col items-center justify-start gap-4"
        >
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center gap-4">
            <StorePreview
              item={item}
              sizeClass={opts.sizeClass || "w-44 h-44"}
              showFaceSwitcher={opts.showFaceSwitcher !== false}
              enableLightbox={opts.enableLightbox !== false}
              targetSize={opts.targetSize || 480}
            />
            <div className="min-w-[160px] max-w-[260px]">
              <p className="font-bold text-slate-900 text-sm">{item.title || item.product_name}</p>
              <p className="text-xs text-slate-500 mt-1">{opts.subtitle || ""}</p>
            </div>
          </div>
        </div>
      </NextIntlClientProvider>,
    );
  });
};

window.mountAdminModal = function mountAdminModal(item, opts = {}) {
  const locale = opts.locale || "ar";
  document.documentElement.lang = locale;
  document.documentElement.dir = "rtl";
  flushSync(() => root.render(null));
  flushSync(() => {
    root.render(
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="UTC">
        <div dir="rtl" className="p-4 bg-slate-100 min-h-screen">
          {opts.mode === "faces" ? (
            <AdminPreview item={item} locale={locale} variant="faces" />
          ) : (
            <OrderPiecePreviewModal item={item} locale={locale} onClose={() => {}} />
          )}
        </div>
      </NextIntlClientProvider>,
    );
  });
};
