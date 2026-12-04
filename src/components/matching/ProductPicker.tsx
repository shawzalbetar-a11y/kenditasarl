import { recipientEligible, recipientAudience, visibleAudiences, recipientSizeEligible } from "@/lib/matchingDemographics";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Search, Check } from "lucide-react";
import { getPlacementById } from "@/lib/printPlacementConfig";
import {
  allowedProducts,
  chooseProduct,
  memberSelection,
  selectionReference,
  selectionIssue,
  targetsFor,
  type Product,
  type Member,
  type Language,
  type Variant,
} from "@/lib/matchingStudio";
import type { MatchingCollectionTemplate } from "@/lib/matchingCollections";
import styles from "./studio.module.css";

export const categoryKey = (p: Product) =>
  p.variants.some((v) => v.modelId) || /phone/.test(p.category)
    ? "phone"
    : /hat/.test(p.category)
      ? "hats"
      : /mug/.test(p.category)
        ? "mugs"
        : "apparel";
export const placementName = (id: string, l: Language) =>
  getPlacementById(id)?.[
    l === "ar" ? "nameAr" : l === "tr" ? "nameTr" : "nameEn"
  ];
export function colorName(v: Variant, l: Language, fallback: string) {
  const s = v.names?.[l] || "";
  return !s || s.startsWith("#") ? fallback : s;
}
export const money = (n: number, l: Language) =>
  new Intl.NumberFormat(l, {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: 2,
  }).format(n);
function PickerImage({sources}:{sources:string[]}) {
  const [index,setIndex]=useState(0);
  return sources[index] ? <img src={sources[index]} alt="" loading="lazy" onError={()=>setIndex(i=>i+1)} /> : null;
}
export default function ProductPicker({
  m,
  products,
  template,
  onChange,
  cursor,
  more,
  maxQty,
  minQty,
  quick = false,
  hidePlacements = false,
}: {
  quick?: boolean;
  hidePlacements?: boolean;
  m: Member;
  products: Product[];
  template: MatchingCollectionTemplate | null;
  onChange: (m: Member) => void;
  cursor: string;
  more: (p?: Product) => void;
  maxQty: number;
  minQty: number;
}) {
  const t = useTranslations("MatchingStudio"),
    lang = useLocale() as Language,
    [search, setSearch] = useState(""),
    [category, setCategory] = useState(""),
    [aud, setAud] = useState("");
  const ids = allowedProducts(template, m.roleId),
    options = products.filter(
      (p) =>
        recipientEligible(p, m) &&
        (!ids || ids.includes(p.id)) &&
        (p.variantCursor ||
          p.variants.some(
            (v) => targetsFor(template, m.roleId, p.id, v).length && Object.keys(v.sizes).some(s=>recipientSizeEligible(p,m,s)),
          )),
    );
  const selected = memberSelection(m, products, template),
    { p, v } = selected;
  const groups = Array.from(new Set(options.map(categoryKey))),
    audiences = Array.from(new Set(options.flatMap(visibleAudiences))),
    recipient=recipientAudience(m);
  const issue=selectionIssue(m,products,template);
  const visible = options.filter(
    (p) =>
      (!groups.some((g) => g === category) || categoryKey(p) === category) &&
      (!audiences.includes(aud) || visibleAudiences(p).includes(aud)) &&
      p[("name_" + lang) as "name_en"]
        .toLocaleLowerCase(lang)
        .includes(search.toLocaleLowerCase(lang)),
  );
  visible.sort((a,b)=>Number(visibleAudiences(b).includes(recipient))-Number(visibleAudiences(a).includes(recipient)));
  const variants =
    p?.variants.filter((v) => targetsFor(template, m.roleId, p.id, v).length) ||
    [];
  const brands = Array.from(
    new Map(
      variants.filter((v) => v.brandId).map((v) => [v.brandId, v]),
    ).values(),
  );
  const models = Array.from(
    new Map(
      variants
        .filter((o) => o.modelId && o.brandId === v?.brandId)
        .map((v) => [v.modelId, v]),
    ).values(),
  );
  return (
    <div className={styles.picker}>
      {!quick && (
        <>
          <label className={styles.search}>
            <Search />
            <input
              type="search"
              aria-label={t("search")}
              placeholder={t("search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          {groups.length > 1 && (
            <div className={styles.chips}>
              {["", ...groups].map((g) => (
                <button
                  key={g}
                  aria-pressed={g === category}
                  onClick={() => setCategory(g)}
                >
                  {t(g || "all")}
                </button>
              ))}
            </div>
          )}
          {!!audiences.length && (
            <label>
              {t("audience")}
              <select value={aud} onChange={(e) => setAud(e.target.value)}>
                <option value="">{t("all")}</option>
                {audiences.map((a) => (
                  <option key={a} value={a}>
                    {t(a)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {visible.length > 0 &&
            !options.some((p) =>
              ["apparel", "hats"].includes(categoryKey(p)),
            ) &&
            ((m.gender && m.gender !== "unknown") ||
              (m.ageGroup && m.ageGroup !== "unknown")) && (
              <p role="status">{t("noApparel")}</p>
            )}
          <div className={styles.productGrid}>
            {visible.map((item) => {
              const variant=(item.id===m.productId && v) || item.variants.find(v=>targetsFor(template,m.roleId,item.id,v).length && Object.entries(v.sizes).some(([size,n])=>n>0 && recipientSizeEligible(item,m,size))) || item.variants[0];
              const audience=aud || recipient;
              const images=Array.from(new Set([variant?.audienceImages?.[audience],variant?.presentationImage,...(variant?.presentationFallbacks || []),variant?.targets[0]?.image].filter((url):url is string=>!!url)));
              return (
                <button
                  key={item.id}
                  aria-pressed={m.productId === item.id}
                  onClick={() => onChange(chooseProduct(m, item, template))}
                >
                  <PickerImage key={JSON.stringify(images)} sources={images} />
                  <strong>
                    {item[("name_" + lang) as "name_en"] || t("piece")}
                  </strong>
                  {!item.variants.some((v) =>
                    Object.values(v.sizes).some((n) => n > 0),
                  ) && <small>{t("sold")}</small>}
                  {m.productId === item.id && <Check />}
                </button>
              );
            })}
          </div>
          {!visible.length && <p role="status">{t("noEligible")}</p>}
          {cursor && <button onClick={() => more()}>{t("more")}</button>}
        </>
      )}
      {m.productId && issue && <p role="status">{t(issue)}</p>}
      {p && !v && recipientEligible(p, m) && (
        <p role="status">{t("unavailableChoice")}</p>
      )}
      {p && (!ids || ids.includes(p.id)) && recipientEligible(p, m) && (
        <div className={styles.options}>
          {!quick && brands.length > 0 && (
            <>
              <label>
                {t("brand")}
                <select
                  value={v?.brandId || ""}
                  onChange={(e) =>
                    onChange(
                      chooseProduct(
                        m,
                        p,
                        template,
                        variants.find((o) => o.brandId === e.target.value),
                      ),
                    )
                  }
                >
                  {brands.map((o) => (
                    <option key={o.brandId} value={o.brandId}>
                      {o.brand?.[lang]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("model")}
                <select
                  value={v?.modelId || ""}
                  onChange={(e) =>
                    onChange(
                      chooseProduct(
                        m,
                        p,
                        template,
                        variants.find((o) => o.modelId === e.target.value),
                      ),
                    )
                  }
                >
                  {models.map((o) => (
                    <option key={o.modelId} value={o.modelId}>
                      {o.model?.[lang]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <fieldset>
            <legend>{t("color")}</legend>
            <div className={styles.chips}>
              {variants
                .filter((o) => !v?.modelId || o.modelId === v.modelId)
                .map((o, i) => (
                  <button
                    key={o.docId}
                    disabled={!Object.entries(o.sizes).some(([size,n]) => n > 0 && recipientSizeEligible(p,m,size))}
                    aria-pressed={m.variantDocId === o.docId}
                    onClick={() => onChange(chooseProduct(m, p, template, o))}
                  >
                    <i style={{ backgroundColor: o.color }} />
                    {colorName(o, lang, t("color") + " " + (i + 1))}
                  </button>
                ))}
            </div>
          </fieldset>
          {p.variantCursor && (
            <button onClick={() => more(p)}>{t("more")}</button>
          )}
          {v && (!m.size || (v.sizes[m.size] ?? 0) < m.quantity) && (
            <p role="status">
              {m.size && (v.sizes[m.size] ?? 0) < m.quantity
                ? (v.sizes[m.size] === 0 ? t("sold") : t("stockChanged"))
                : t("unavailableChoice")}
            </p>
          )}
          {v && !v.modelId && (
            <fieldset>
              <legend>{t("size")}</legend>
              <div className={styles.chips}>
                {Object.entries(v.sizes).filter(([size])=>recipientSizeEligible(p,m,size)).map(([s, n]) => (
                  <button
                    key={s}
                    aria-pressed={m.size === s}
                    disabled={n < 1}
                    onClick={() => onChange({ ...m, size: s, offerKey:v.offerKeys?.[s] })}
                  >
                    {/^standard$/i.test(s) ? t("oneSize") : s}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {!hidePlacements && <fieldset>
            <legend>{t("placement")}</legend>
            <div className={styles.chips}>
              {selected.targets.map((tg) => (
                <button
                  key={tg.face + "/" + tg.placementId}
                  aria-pressed={tg === selected.target}
                  onClick={() =>
                    onChange({
                      ...m,
                      face: tg.face,
                      placementId: tg.placementId,
                      ...(tg !== selected.target && selectionReference(v,tg)),
                    })
                  }
                >
                  {placementName(tg.placementId, lang) || t("placement")}
                </button>
              ))}
            </div>
          </fieldset>}
          <div className={styles.optionFoot}>
            <label>
              {t("qty")}
              <input
                type="number"
                min={minQty}
                max={maxQty}
                value={m.quantity}
                onChange={(e) =>
                  onChange({
                    ...m,
                    quantity: Math.max(
                      minQty,
                      Math.min(maxQty, Number(e.target.value) || 1),
                    ),
                  })
                }
              />
            </label>
            {v && (
              <span>
                {v.sizes[m.size]
                  ? t("stock", { count: v.sizes[m.size] })
                  : t("sold")}
              </span>
            )}
            {!issue && v?.price != null && <strong>{money(v.price, lang)}</strong>}
          </div>
        </div>
      )}
    </div>
  );
}
