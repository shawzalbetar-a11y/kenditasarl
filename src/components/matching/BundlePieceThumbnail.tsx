"use client";

import dynamic from "next/dynamic";
import { Component, type ComponentProps, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";

function PreviewLoading() {
  const t = useTranslations("Cart");
  return (
    <span role="status" aria-label={t("previewLoading")} className="grid h-full place-items-center">
      <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
    </span>
  );
}

const BrowserThumbnail = dynamic(() => import("./BundlePieceThumbnailBrowser"), {
  ssr: false,
  loading: PreviewLoading,
});

class PreviewBoundary extends Component<{ children: ReactNode; fallback: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function BundlePieceThumbnail({
  sizeClass = "w-20 h-20 sm:w-24 sm:h-24",
  ...props
}: ComponentProps<typeof BrowserThumbnail>) {
  const t = useTranslations("Cart");
  return (
    <div className={`${sizeClass} shrink-0`}>
      <PreviewBoundary
        key={props.item.id}
        fallback={<span role="status" className="text-xs">{t("previewUnavailable")}</span>}
      >
        <BrowserThumbnail {...props} sizeClass="w-full h-full" />
      </PreviewBoundary>
    </div>
  );
}
