"use client";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
function Loading() {
  const t = useTranslations("MatchingStudio");
  return (
    <p className="p-8 text-center" role="status">
      {t("loading")}
    </p>
  );
}
const Studio = dynamic(() => import("../matching/MatchingStudio"), {
  ssr: false,
  loading: Loading,
});
export default function MatchingEditor(props: {
  slug: string;
  draftId: string;
}) {
  return <Studio {...props} />;
}
