"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { fabric } from "fabric";
import { useTranslations, useLocale } from "next-intl";
import Link from "next/link";
import {
  Sparkles,
  UsersRound,
  UserRoundPlus,
  UserRound,
  Plus,
  Minus,
  Undo2,
  Redo2,
  Bookmark,
  Eye,
  ShoppingBag,
  Check,
  X,
  Pencil,
  Copy,
  Trash2,
  FolderOpen,
  Shirt,
  Layers3,
  ArrowUpRight,
  Package,
  RotateCcw,
} from "lucide-react";
import { useWorkspace } from "./useWorkspace";
import CalibrationReview from "./CalibrationReview";
import DesignWorkbench from "./DesignWorkbench";
import {
  recipientGenders,
  recipientAges,
  roleDefaults,
  recipientEligible,
} from "@/lib/matchingDemographics";
import ProductPicker, {
  colorName,
  placementName,
  money,
} from "./ProductPicker";
import { ProductSurface, raster } from "./ProductPreview";
import StudioDialog from "@/components/editor/StudioDialog";
import {
  getPricingSettings,
  calculateCustomProductPrice,
  DEFAULT_PRICING_CONFIG,
} from "@/lib/pricing";
import {
  validateMatchingRoles,
  aggregateMatchingQuantities,
} from "@/lib/matchingCollections";
import {
  memberRoles,
  newMember,
  newPiece,
  defaultNewPiecePersonalization,
  duplicateMember,
  hasDuplicatePieceIds,
  roleMemberCount,
  evaluatePieceReadiness,
  resolvePieceDiagnostics,
  memberPieces, pieceToMemberView, pieceAreas, withPieceAreas, resetPrintArea,
  updateMemberPieces,
  addPieceToMember,
  removePieceFromMember,
  updatePieceInMember,
  pieceArt,
  pieceFinalArt,
  pieceTransform,
  applyPieceTransform,
  pieceHasIndependentArtwork,
  pieceHasPersonalText,
  updatePieceArtwork,
  addPiecePersonalText,
  countProductPieces,
  countMembers,
  allowedProducts,
  chooseProduct,
  memberSelection,
  memberArt,
  memberSourceArt, memberTransform,
  needsTextReview,
  permitsPersonalization,
  memberPermitsPersonalization,
  reconcilePolicy,
  selectionReference,
  selectionIssue,
  canReviewCalibration,
  canAdd,
  canRemove,
  projectStudioArt,
  type Member,
  type Piece,
  type PieceDiagnostic,
  type Language,
  type Layer,
} from "@/lib/matchingStudio";
import styles from "./studio.module.css";

type Panel =
  | ""
  | "recipient"
  | "edit"
  | "configure"
  | "addProduct"
  | "preview"
  | "review"
  | "personalize"
  | "calibration"
  | "drafts";
export default function MatchingStudio({
  slug,
  draftId,
}: {
  slug: string;
  draftId: string;
}) {
  const t = useTranslations("MatchingStudio"),
    lang = useLocale() as Language;
  const store = useWorkspace(slug, draftId),
    { workspace: s, template, products, change } = store;
  const [detail, setDetail] = useState(""),
    [focusLayer, setFocusLayer] = useState<{ id: string; request: number }>();
  const [activeId, setActiveId] = useState(""), // active member ID
    [activePieceId, setActivePieceId] = useState<string | null>(null), // active piece ID within member
    [selectedAreaId, setSelectedAreaId] = useState(""),
    [draftPieceMember, setDraftPieceMember] = useState<Member | null>(null),
    [panel, setPanel] = useState<Panel>(""),
    [individual, setIndividual] = useState(true);
  const reduceMotion = useReducedMotion();
  const [drafts, setDrafts] = useState<
      { id: string; title: string; readOnly: boolean; slug?: string }[]
    >([]),
    [pricing, setPricing] = useState(DEFAULT_PRICING_CONFIG);
  useEffect(() => {
    let live = true;
    getPricingSettings().then((p) => {
      if (live) setPricing(p);
    });
    return () => {
      live = false;
    };
  }, []);
  const reviewArt =
    panel === "review" && s
      ? s.members.flatMap((m) => {
          const pieces = memberPieces(m);
          if (m.pieces !== undefined && pieces.length === 0) {
            return [{ key: m.id, art: [], rect: undefined, clip: undefined }];
          }
          if (pieces.length === 0) {
            const legacySel = memberSelection(m, products, template);
            return [
              {
                key: m.id,
                art: memberArt(s.layers, m),
                rect: legacySel.target?.rect,
                clip: legacySel.target?.clip,
              },
            ];
          }
          return pieces.flatMap(physical => pieceAreas(physical).map((piece) => {
            const view = pieceToMemberView(m, piece);
            const sel = memberSelection(view, products, template);
            return {
              key: physical.additionalPrintAreas?.length ? JSON.stringify([piece.id, piece.placementId]) : piece.id,
              art: pieceFinalArt(s.layers, piece),
              rect: sel.target?.rect,
              clip: sel.target?.clip,
            };
          }));
        })
      : [];
  const reviewKey = JSON.stringify(reviewArt);
  const [renderCheck, setRenderCheck] = useState<{
    key: string;
    ok: boolean;
    failedKeys: string[];
    emptyPrintableKeys: string[];
  }>({ key: "", ok: false, failedKeys: [], emptyPrintableKeys: [] });
  useEffect(() => {
    if (panel !== "review") return;
    let current = true;
    Promise.allSettled(
      reviewArt.map(({ key: itemKey, art, rect, clip }) => {
        if (!rect) return Promise.reject(new Error(itemKey));
        if (!art.length) return Promise.resolve("");
        return raster(art, rect, clip ? { clip } : undefined);
      }),
    ).then((results) => {
      if (!current) return;
      const failedKeys: string[] = [];
      const emptyPrintableKeys: string[] = [];
      reviewArt.forEach((item, idx) => {
        const res = results[idx];
        if (res?.status === "rejected") {
          const msg = res.reason instanceof Error ? res.reason.message : "";
          if (msg === "EMPTY_PRINTABLE") emptyPrintableKeys.push(item.key);
          else failedKeys.push(item.key);
        }
      });
      setRenderCheck({
        key: reviewKey,
        ok: failedKeys.length === 0 && emptyPrintableKeys.length === 0,
        failedKeys,
        emptyPrintableKeys,
      });
    });
    return () => {
      current = false;
    };
  }, [reviewKey, panel]);
  if (store.locked) return (
    <section className={styles.loading} dir={lang === "ar" ? "rtl" : "ltr"} aria-labelledby="locked-design">
      <div className={styles.lockedCard}>
        <Bookmark aria-hidden="true" />
        <h1 id="locked-design">{t("draftLockedTitle")}</h1>
        <p>{store.translateError(Error(store.locked.reason))}</p>
        <div className={styles.lockedActions}>
          <button className={styles.primary} disabled={store.busy} onClick={store.copyLocked}><Copy />{t("copyDraft")}</button>
          <button className={styles.save} disabled={store.busy} onClick={store.startFresh}><Plus />{t("startNewDesign")}</button>
        </div>
        {store.error && <p role="alert">{store.error}</p>}
      </div>
    </section>
  );
  if (!s)
    return (
      <div className={styles.loading} role="status">
        <Sparkles />
        <p>{store.error || t("loading")}</p>
        {store.error && <button onClick={store.retry}>{t("back")} ↻</button>}
      </div>
    );
  const members = s.members,
    active = members.find((m) => m.id === activeId) || members[0],
    role = template?.suggestedRoles.find((r) => r.id === active?.roleId);
  const roleName = (id: string) =>
    template?.suggestedRoles.find((r) => r.id === id)?.label[lang] ||
    (memberRoles.includes(id as any)
      ? t(id === "custom" ? "other" : id)
      : t("other"));
  const label = (m: Member) => {
    if (m.personalName || m.roleLabel) return m.personalName || m.roleLabel;
    const same = members.filter(
      (o) => o.roleId === m.roleId && !o.personalName && !o.roleLabel,
    );
    return (
      roleName(m.roleId) +
      (same.length > 1
        ? " " +
          new Intl.NumberFormat(lang).format(
            same.findIndex((o) => o.id === m.id) + 1,
          )
        : "")
    );
  };
  const pieceAsMember = (m: Member, piece: Piece | null): Member =>
    piece ? pieceToMemberView(m, piece) : m;

  const resolveAreaRow = (m: Member, pieceToUse: Piece | null) => {
    const evalResult = evaluatePieceReadiness({
      member: m,
      piece: pieceToUse,
      sharedLayers: s.layers,
      products,
      template,
    });
    const { view, p, v, target, art, blockingCode } = evalResult;
    let spec = "";
    if (!evalResult.selectionIssue && v) {
      const displaySize =
        v.model?.[lang] ||
        (view.size && /^standard$/i.test(view.size)
          ? t("oneSize")
          : view.size);
      spec = [colorName(v, lang, t("color")), displaySize]
        .filter(Boolean)
        .join(" · ");
    }

    const issue = evalResult.selectionIssue;
    const ready =
      !issue &&
      !!v &&
      !!target &&
      v.price != null &&
      art.length > 0 &&
      !target.missingDtfMirror;
    const status = blockingCode ? t(blockingCode) : "";

    return {
      m,
      p,
      v,
      target,
      art,
      spec,
      status,
      issue,
      blockingCode,
      ready,
      piece: pieceToUse,
    };
  };

  const resolvePieceRow = (m: Member, physical: Piece | null) => {
    const areas = (physical ? pieceAreas(physical) : [null]).map(area => resolveAreaRow(m, area));
    const first = areas[0];
    const facesData: Record<string, {objects: Layer[]}> = {};
    const selectedPlacementIds: string[] = [];
    for (const area of areas) {
      if (!area.target) continue;
      const {face, placementId} = area.target;
      (facesData[face] ??= {objects: []}).objects.push(...area.art.map(layer => ({...layer, assignedPlacementId: placementId})));
      selectedPlacementIds.push(placementId);
    }
    const price = first.v?.price != null && areas.every(area => area.target && !area.issue)
      ? calculateCustomProductPrice({basePrice: first.v.price, facesData, selectedPlacementIds,
          garmentType: first.p?.category, pricingConfig: pricing, locale: lang})
      : null;
    return {...first, piece: physical, areas, price, ready: areas.every(area => area.ready),
      issue: areas.find(area => area.issue)?.issue, status: areas.find(area => area.status)?.status || ""};
  };

  // Build member groups (all pieces per member) for grouped preview/review & totals
  const memberGroups = members.map((m) => {
    const pieces = memberPieces(m);
    const pieceRows =
      pieces.length > 0
        ? pieces.map((piece) => resolvePieceRow(m, piece))
        : [resolvePieceRow(m, null)];
    return { m, pieces, pieceRows };
  });
  const allPieceRows = memberGroups.flatMap((g) => g.pieceRows);

  // Build rows - use activePiece if available for active member, otherwise first piece
  const rows = memberGroups.map((g) => {
    if (g.m.id === active?.id && activePieceId) {
      return (
        g.pieceRows.find((pr) => pr.piece?.id === activePieceId) ??
        g.pieceRows[0]
      );
    }
    return g.pieceRows[0];
  });
  const allAreaRows = allPieceRows.flatMap(r => r.areas);
  const physicalRow = rows.find((r) => r.m.id === active?.id),
    row = physicalRow?.areas.find(area => area.piece?.placementId === selectedAreaId) ?? physicalRow?.areas[0],
    activeMember = active,
    activePiece = row?.piece ?? null,
    activeMemberView = active ? pieceAsMember(active, activePiece) : undefined,
    activePersonalization =
      activePiece?.personalization ??
      active?.personalization ?? { mode: "shared" as const },
    totalAreas = allAreaRows.filter(r => r.piece?.placementId).length,
    totalMembers = countMembers(s),
    totalPieces = countProductPieces(s),
    totalQuantity = allPieceRows.reduce(
      (n, r) => n + (r.piece?.quantity ?? 0),
      0,
    ),
    estimated = allPieceRows.reduce(
      (n, r) =>
        n + (r.price?.totalPrice ?? 0) * (r.piece?.quantity ?? r.m.quantity),
      0,
    );
  const policyChanged =
    !!template &&
    (s.policy !== (template.designMode || "shared") ||
      members.some((m) => !memberPermitsPersonalization(template, m)));
  const personalCanvas = individual && activePersonalization.mode === "text";
  const permitted =
      !policyChanged &&
      (!template ||
        ["personalized", "individual"].includes(template.designMode || "shared")),
    isOwn =
      individual && permitted && activePersonalization.mode !== "shared";
  const editingOtherMaster = !isOwn && activePersonalization.mode !== "shared";
  const title = template?.title[lang] || t("custom"),
    roleCount = roleMemberCount(
      members.filter((m) => m.roleId === active?.roleId && m.id !== active?.id),
    );
  const activeSize = activePiece ? activePiece.size : active?.size ?? "";
  const maxQty = Math.max(
    1,
    Math.min(
      30,
      (role?.maxQuantity ?? 30) - roleCount,
      row?.v?.sizes[activeSize] ?? 30,
    ),
  );
  const choose = (id: string) => {
    setSelectedAreaId("");
    setActiveId(id);
    const member = members.find((m) => m.id === id);
    if (member) {
      const pieces = memberPieces(member);
      const first = pieces[0] ?? null;
      setActivePieceId(first ? first.id : null);
      setIndividual(
        first
          ? first.personalization?.mode !== "shared"
          : member.personalization.mode !== "shared",
      );
    } else {
      setActivePieceId(null);
      setIndividual(false);
    }
    void store.refresh();
  };

  // Select a piece within current member
  const selectPiece = (pieceId: string | null) => {
    setSelectedAreaId("");
    setActivePieceId(pieceId);
    if (pieceId && activeMember) {
      const pieces = memberPieces(activeMember);
      const piece = pieces.find((p) => p.id === pieceId);
      if (piece) {
        setIndividual(piece.personalization?.mode !== "shared");
      }
    }
  };

  function update(m: Member) {
    if (
      active?.productId !== m.productId ||
      active?.variantDocId !== m.variantDocId ||
      active?.gender !== m.gender ||
      active?.ageGroup !== m.ageGroup
    )
      void store.refresh();
    change((s) => ({
      ...s,
      members: s.members.map((o) => (o.id === m.id ? m : o)),
    }));
  }

  // Update piece-specific artwork/config
  function updatePiece(pieceId: string, updates: Partial<Piece>) {
    if (!active) return;
    if (
      (updates.productId && updates.productId !== activePiece?.productId) ||
      (updates.variantDocId && updates.variantDocId !== activePiece?.variantDocId)
    ) {
      void store.refresh();
    }
    const physical = memberPieces(active).find(p => p.id === pieceId);
    if (!physical || !activePiece) return;
    const areas = pieceAreas(physical).map(area => area.placementId === activePiece.placementId ? {...area, ...updates} : area);
    const updatedMember = updatePieceInMember(active, pieceId, withPieceAreas(physical, areas));
    update(updatedMember);
  }

  function updateActivePieceFromMemberView(mView: Member) {
    if (!active) return;
    if (!activePiece) {
      update(mView.productId && mView.pieces?.length === 0
        ? updateMemberPieces(mView, memberPieces({...mView, pieces: undefined}))
        : mView);
      return;
    }
    const physical = physicalRow?.piece;
    if (!physical) return;
    const changedSku = physical.productId !== mView.productId || physical.variantDocId !== mView.variantDocId;
    const available = memberSelection(mView, products, template);
    const original = pieceAreas(physical);
    const mapped = original.map(area => {
      if (!changedSku) return area;
      const target = available.targets.find(t => t.placementId === area.placementId && t.face === area.face);
      return target ? {...area, ...selectionReference(available.v, target)} : null;
    });
    if (changedSku && mapped.some(area => !area) && original.length > 1 && !window.confirm(t("replaceAreasConfirm"))) return;
    const retained = mapped.filter((a): a is Piece => a !== null);
    const nextAreas = retained.length && (changedSku || physical.placementId) ? retained : [{...activePiece, ...selectionReference(available.v, available.target),
      face: mView.face, placementId: mView.placementId}];
    const configured = {...physical, productId: mView.productId, variantDocId: mView.variantDocId,
      size: mView.size, quantity: mView.quantity, offerKey: mView.offerKey};
    const updatedMember = updatePieceInMember(active, physical.id, withPieceAreas(configured, nextAreas));
    if (changedSku) selectArea(nextAreas[0]);
    update({
      ...updatedMember,
      gender: mView.gender,
      ageGroup: mView.ageGroup,
    });
  }

  // Open Add Product modal with an isolated draft piece (cancel will not mutate member)
  function openAddProductModal() {
    if (!active) return;
    const ids = allowedProducts(template, active.roleId);
    const defaultProduct =
      products.find((p) =>
        (!ids || ids.includes(p.id)) &&
        recipientEligible(p, active) &&
        p.variants.length > 0,
      ) ?? products[0];
    let draft: Member = {
      ...active,
      productId: "",
      variantDocId: "",
      size: "",
      face: "",
      placementId: "",
      revision: "",
      geometryKey: undefined,
      geometryFamily: undefined,
      offerKey: undefined,
      quantity: 1,
      fitting: undefined,
      personalization: { mode: "shared" },
      previousPersonalization: undefined,
    };
    if (defaultProduct) {
      draft = chooseProduct(draft, defaultProduct, template);
    }
    setDraftPieceMember(draft);
    setPanel("addProduct");
  }

  // Add a new product to current member
  function addProductToMember(pieceData?: Partial<Piece>) {
    if (!active) return;
    const updatedMember = addPieceToMember(active, pieceData);
    const newPieces = memberPieces(updatedMember);
    const added = newPieces[newPieces.length - 1];
    update(updatedMember);
    if (added) {
      setSelectedAreaId("");
      setActivePieceId(added.id);
      setIndividual(added.personalization?.mode !== "shared");
    }
  }

  function confirmAddProduct() {
    if (
      !active ||
      !draftPieceMember?.productId ||
      !draftPieceMember?.variantDocId ||
      !draftPieceMember?.size ||
      !draftPieceMember?.placementId
    ) {
      setPanel("");
      setDraftPieceMember(null);
      return;
    }
    const initialPersonalization = defaultNewPiecePersonalization(
      s!,
      template,
      activePersonalization,
    );
    addProductToMember({
      productId: draftPieceMember.productId,
      variantDocId: draftPieceMember.variantDocId,
      size: draftPieceMember.size,
      face: draftPieceMember.face,
      placementId: draftPieceMember.placementId,
      revision: draftPieceMember.revision,
      geometryKey: draftPieceMember.geometryKey,
      geometryFamily: draftPieceMember.geometryFamily,
      offerKey: draftPieceMember.offerKey,
      quantity: draftPieceMember.quantity || 1,
      scaleMultiplier: draftPieceMember.scaleMultiplier,
      fitting: draftPieceMember.fitting,
      personalization: initialPersonalization,
    });
    setDraftPieceMember(null);
    setPanel("");
  }

  // Remove product from current member
  function removeProductFromMember(pieceId: string) {
    if (!active) return;
    const updatedMember = removePieceFromMember(active, pieceId);
    const remainingPieces = memberPieces(updatedMember);
    update(updatedMember);
    if (remainingPieces.length > 0) {
      setSelectedAreaId("");
      setActivePieceId(remainingPieces[0].id);
      setIndividual(remainingPieces[0].personalization?.mode !== "shared");
    } else {
      setActivePieceId(null);
      setIndividual(false);
    }
  }

  // Reset selected piece to shared design
  function resetPieceToShared() {
    if (!s || !active || !activePiece || !s.layers.length || policyChanged) return;
    const physical = physicalRow?.piece;
    if (!physical) return;
    update(updatePieceInMember(active, physical.id, withPieceAreas(physical, pieceAreas(physical).map(resetPrintArea))));
    setIndividual(false);
  }

  // Reset all pieces in workspace to shared design (global reset)
  function resetAllToShared() {
    if (!s || !s.layers.length || policyChanged) return;
    const hasNonShared = members.some((m) =>
      memberPieces(m).flatMap(pieceAreas).some(hasAreaEdits),
    );
    if (!hasNonShared) return;
    if (!window.confirm(t("resetAllConfirm"))) {
      return;
    }

    change((ws) => ({
      ...ws,
      members: ws.members.map((m) => {
        const pieces = memberPieces(m);
        if (pieces.length === 0) return m;
        const updatedPieces = pieces.map(p => withPieceAreas(p, pieceAreas(p).map(resetPrintArea)));
        return updateMemberPieces(m, updatedPieces);
      }),
    }));
    setIndividual(false);
  }

  function hasAreaEdits(area: Piece) {
    return area.personalization.mode !== "shared" || !!area.fitting || (area.scaleMultiplier ?? 1) !== 1;
  }
  function selectArea(area: Piece) {
    setSelectedAreaId(area.placementId);
    setIndividual(area.personalization.mode !== "shared");
  }
  const physical = physicalRow?.piece;
  const configuredAreas = physical ? pieceAreas(physical) : [];
  const availableAreas = activeMemberView ? memberSelection(activeMemberView, products, template).targets.filter(target =>
    configuredAreas.every(area => area.placementId !== target.placementId && area.placementId !== "mug_full_wrap") &&
    (!configuredAreas.length || target.placementId !== "mug_full_wrap") && (!row?.target || row.target.method === target.method)) : [];
  function addArea(placementId: string) {
    const target = availableAreas.find(t => t.placementId === placementId);
    if (!active || !physical || !target || !s || policyChanged) return;
    const area: Piece = {...physical, face: target.face, placementId, ...selectionReference(row?.v, target),
      scaleMultiplier: 1, fitting: undefined, previousPersonalization: undefined,
      personalization: !template ? {mode: "independent", layers: []} : defaultNewPiecePersonalization(s, template)};
    update(updatePieceInMember(active, physical.id, withPieceAreas(physical, [...configuredAreas, area])));
    selectArea(area);
  }
  function removeArea() {
    if (!active || !physical || !activePiece || configuredAreas.length < 2 || !window.confirm(t("removeAreaConfirm"))) return;
    const kept = configuredAreas.filter(a => a.placementId !== activePiece.placementId);
    update(updatePieceInMember(active, physical.id, withPieceAreas(physical, kept)));
    selectArea(kept[0]);
  }
  const memberProducts = active ? memberPieces(active) : [];
  const profileFields =
    active &&
    (["gender", "ageGroup"] as const).map((field) => (
      <label key={field}>
        {t(field)}
        <select
          aria-label={t(field)}
          disabled={!!role?.[field]}
          value={active[field] ?? roleDefaults(active.roleId)[field]}
          onChange={(e) => update({ ...active, [field]: e.target.value })}
        >
          {(field === "gender" ? recipientGenders : recipientAges).map(
            (value) => (
              <option key={value} value={value}>
                {t("profile_" + value)}
              </option>
            ),
          )}
        </select>
      </label>
    ));
  function add(id: string, copy?: Member) {
    if (!canAdd(members, id, template)) return;
    const r = template?.suggestedRoles.find((r) => r.id === id);
    let m = {
      ...newMember(id, 1, template?.designMode, s!.layers),
      ...(r?.gender && { gender: r.gender }),
      ...(r?.ageGroup && { ageGroup: r.ageGroup }),
    };
    if (copy) m = duplicateMember(copy, m.id);
    else if (template) {
      const ids = allowedProducts(template, id),
        p = products.find((p) => p.id === (r?.defaultProductId || ids?.[0]));
      if (p) m = chooseProduct(m, p, template);
    }
    change((s) => ({ ...s, members: [...s.members, m] }));
    const firstPiece = memberPieces(m)[0] ?? null;
    setSelectedAreaId("");
    setActiveId(m.id);
    setActivePieceId(firstPiece ? firstPiece.id : null);
    setIndividual(
      firstPiece
        ? firstPiece.personalization?.mode !== "shared"
        : m.personalization.mode !== "shared",
    );
    void store.refresh();
    setPanel(copy ? "" : m.productId ? "edit" : "configure");
  }
  function setPolicy(mode: "text" | "shared" | "independent") {
    if (
      !active ||
      !permitted ||
      (mode === "independent" && template?.designMode === "personalized")
    )
      return;
    const currentMode = activePersonalization.mode;
    const memberCtx = activeMemberView ?? active;
    if (currentMode !== mode) {
      if (
        currentMode !== "shared" &&
        !window.confirm(t(mode === "shared" ? "resetConfirm" : "switchConfirm"))
      )
        return;
      const nextPersonalization =
        mode === "shared"
          ? ({ mode } as const)
          : mode === "text"
            ? ({ mode, values: {} } as const)
            : {
                mode,
                layers: memberSourceArt(s!.layers, memberCtx).map((o) => {
                  if (
                    activePersonalization.mode !== "text" ||
                    !Object.hasOwn(activePersonalization.values, o.id)
                  )
                    return structuredClone(o);
                  const Text =
                    o.type === "textbox"
                      ? fabric.Textbox
                      : o.type === "i-text"
                        ? fabric.IText
                        : fabric.Text;
                  const measured = new Text(o.text, o);
                  return {
                    ...o,
                    width: measured.width,
                    height: measured.height,
                  };
                }),
              };
      if (activePiece) {
        updatePiece(activePiece.id, {
          personalization: nextPersonalization,
          previousPersonalization:
            currentMode !== "shared" ? activePersonalization : activePiece.previousPersonalization,
        });
      } else {
        update({
          ...active,
          personalization: nextPersonalization,
        });
      }
    }
    setIndividual(mode !== "shared");
    if (mode !== "text") setPanel("");
  }
  function updateArt(layers: Layer[]) {
    if (isOwn) {
      if (activePersonalization.mode === "text") {
        const next = { ...activePersonalization, personalLayers: layers };
        if (activePiece) updatePiece(activePiece.id, { personalization: next });
        else update({ ...active, personalization: next });
      }
      if (activePersonalization.mode === "independent") {
        const next = { mode: "independent" as const, layers };
        if (activePiece) updatePiece(activePiece.id, { personalization: next });
        else update({ ...active, personalization: next });
      }
    } else change((s) => ({ ...s, layers }));
  }
  function addPersonal() {
    if (!active || !permitted || !row?.target) return;
    const id = "personal-" + crypto.randomUUID(),
      p = activePersonalization;
    const existing =
      p.mode === "independent"
        ? p.layers
        : p.mode === "text"
          ? p.personalLayers || []
          : [];
    const text = new fabric.Textbox(t("sample"), {
      width: 600,
      fontSize: 40,
      fontFamily: "Cairo",
      fontWeight: "normal",
      textAlign: "center",
      direction: lang === "ar" ? "rtl" : "ltr",
      fill:
        row.v &&
        !row.v.modelId &&
        /^#(?:[0-7][\da-f]){3}$/i.test(row.v.color)
          ? "#ffffff"
          : "#242238",
      originX: "center",
      originY: "center",
      left: 500,
      top: 450 + (existing.length % 4) * 60,
    });
    const layers = [...existing, { ...text.toObject(), id }];
    const nextPersonalization =
      p.mode === "independent"
        ? { ...p, layers }
        : { ...(p.mode === "text" ? p : { mode: "text" as const, values: {} }), personalLayers: layers };
    if (activePiece) {
      updatePiece(activePiece.id, { personalization: nextPersonalization });
    } else {
      update({ ...active, personalization: nextPersonalization });
    }
    setIndividual(true);
    setPanel("");
    setFocusLayer({ id, request: Date.now() });
  }
  const issues =
    panel === "review"
      ? allAreaRows.flatMap((r) =>
          r.target
            ? projectStudioArt(
                r.art,
                r.target.rect,
                !!r.v?.modelId && !!(r.target.clip || r.target.mask),
              ).issues.map((issue) => ({ ...issue, r }))
            : [],
        )
      : [];
  function validate() {
    if (store.syncFailure) return "refreshFailed";
    if (policyChanged) return "policyChanged";
    if (hasDuplicatePieceIds(members)) return "duplicatePiece";
    if (allPieceRows.length > 30) return "limit";
    const invalid = allPieceRows.find((r) => r.issue);
    if (invalid) return invalid.issue;
    if (allPieceRows.some((r) => r.p && !recipientEligible(r.p, r.m)))
      return "ineligible";
    if (
      !allPieceRows.length ||
      allAreaRows.some(
        (r) =>
          !r.v ||
          !r.target ||
          r.v.price == null ||
          !r.art.length ||
          !(r.piece ? r.piece.size : r.m.size),
      )
    )
      return "incomplete";

    const totals = aggregateMatchingQuantities(members);
    if (
      allPieceRows.some((r) => {
        const pid = r.piece ? r.piece.productId : r.m.productId;
        const vid = r.piece ? r.piece.variantDocId : r.m.variantDocId;
        const sz = r.piece ? r.piece.size : r.m.size;
        return (r.v!.sizes[sz] ?? 0) < (totals.get(JSON.stringify([pid, vid, sz])) ?? 0);
      })
    )
      return "stockChanged";
    try {
      if (template) validateMatchingRoles(template, members);
    } catch {
      return "limit";
    }
    if (
      allAreaRows.some((r) =>
        needsTextReview(s!.layers, pieceAsMember(r.m, r.piece)),
      )
    )
      return "nameCheck";
    if (allAreaRows.some(({ target }) => target?.missingDtfMirror))
      return "nameCalibration";
    if (issues.some((i) => i.reason === "emptyPrintable")) return "noPrintableContent";
    return issues.length ? "bounds" : "";
  }
  const pieceDiagnostics: PieceDiagnostic[] =
    panel === "review" && s
      ? resolvePieceDiagnostics({
          workspace: s,
          products,
          template,
          failedRenderKeys:
            renderCheck.key === reviewKey && renderCheck.failedKeys.length > 0
              ? new Set(renderCheck.failedKeys)
              : undefined,
          emptyPrintableKeys:
            renderCheck.key === reviewKey && renderCheck.emptyPrintableKeys.length > 0
              ? new Set(renderCheck.emptyPrintableKeys)
              : undefined,
        })
      : [];
  const problem =
    panel === "review"
      ? validate() ||
        (renderCheck.key !== reviewKey
          ? "assetLoading"
          : renderCheck.emptyPrintableKeys.length > 0
            ? "noPrintableContent"
            : !renderCheck.ok
              ? "assetFailed"
              : "")
      : "";
  const draftsOpen = async () => {
    try {
      setDrafts(await store.listDrafts());
      setPanel("drafts");
    } catch (e) {
      store.setError(store.translateError(e));
    }
  };
  const detailRow =
    panel === "preview"
      ? allPieceRows.find((r) => (r.piece?.id || r.m.id) === detail)
      : undefined;
  const openPreview = () => {
    setDetail("");
    setPanel("preview");
  };
  const panelTitle =
    panel === "recipient"
      ? t("recipient")
      : panel === "configure"
        ? t("configure")
        : panel === "addProduct"
          ? t("addProduct")
          : panel === "personalize"
            ? activePiece
              ? t("personalizePiece")
              : t("personalize")
            : panel
              ? t(panel)
              : "";
  const thumb = (r: Pick<ReturnType<typeof resolveAreaRow>, "target" | "art">) => (
    <div className={styles.thumb}>
      <ProductSurface target={r.target} layers={r.art} />
    </div>
  );
  return (
    <div
      className={styles.studio}
      dir={lang === "ar" ? "rtl" : "ltr"}
      aria-busy={store.busy}
    >
      <header className={styles.top}>
        <div className={styles.brandMark}>
          <Sparkles />
        </div>
        <div className={styles.titleBlock}>
          <Link href={"/" + lang + "/matching-collections"}>
            {t("back")} <span>/</span> {t("title")}
          </Link>
          <h1>{title}</h1>
        </div>
        <div className={styles.toolsTop}>
          <button
            className={styles.icon}
            title={t("undo")}
            aria-label={t("undo")}
            disabled={!store.history.back.length || store.busy}
            onClick={() => store.travel(true)}
          >
            <Undo2 />
          </button>
          <button
            className={styles.icon}
            title={t("redo")}
            aria-label={t("redo")}
            disabled={!store.history.next.length || store.busy}
            onClick={() => store.travel(false)}
          >
            <Redo2 />
          </button>
          <button
            className={styles.icon}
            aria-label={t("drafts")}
            title={t("drafts")}
            onClick={draftsOpen}
          >
            <FolderOpen />
          </button>
          <button
            className={styles.save}
            aria-label={t("save")}
            title={t("save")}
            onClick={() => store.save()}
            disabled={store.busy}
          >
            <Bookmark />
            <span>{t(store.busy ? "savingDraft" : "save")}</span>
          </button>
          <button
            className={styles.previewTop}
            onClick={openPreview}
            disabled={!members.length}
          >
            <Eye />
            {t("preview")}
          </button>
          <button
            className={styles.primary}
            onClick={() => {
              setPanel("review");
              void store.refresh(true);
              void getPricingSettings().then(setPricing);
            }}
          >
            <ShoppingBag />
            {t("review")}
          </button>
        </div>
      </header>
      {policyChanged && template && <div className={styles.notice} role="status">
        <span>{t("policyChanged")} {t("policy_"+(template.designMode || "shared"))}</span>
        <button onClick={()=>{change(s=>reconcilePolicy(s,template));store.setError("");}}>{t("acceptPolicy")}</button></div>}
      {store.error && (
        <p role="status" className={styles.notice}>
          {store.error}
          {store.errorTarget?.memberId && (
            <button
              onClick={() => {
                choose(store.errorTarget!.memberId!);
                if (store.errorTarget!.pieceId) selectPiece(store.errorTarget!.pieceId);
                if (store.errorTarget!.placementId) setSelectedAreaId(store.errorTarget!.placementId);
                store.setError("");
                setPanel("configure");
              }}
            >
              {t("configure")}
            </button>
          )}
          {["NEEDS_REVIEW", "TEMPLATE_STALE", "PRICE_CHANGED"].includes(store.errorCode) && (
            <button
              onClick={() => {
                store.setError("");
                void store.refresh(true);
              }}
            >
              {t("recheckReview")}
            </button>
          )}
          {store.error===t("stale") && <button onClick={store.retry}>{t("reopenDraft")}</button>}
          <button aria-label={t("close")} onClick={() => store.setError("")}>
            <X />
          </button>
        </p>
      )}
      <div
        className={styles.grid}
        ref={(node) => {
          node?.toggleAttribute("inert", store.busy);
        }}
      >
        <aside className={styles.sidebar}>
          <div className={styles.panelTitle}>
            <UsersRound />
            <h2>{t("members")}</h2>
            <b>{members.length}</b>
          </div>
          <button
            className={styles.shared}
            aria-pressed={!isOwn}
            onClick={() => setIndividual(false)}
          >
            <Layers3 />
            {t("shared")}
          </button>
          <div className={styles.memberList}>
            <AnimatePresence initial={false}>
              {memberGroups.map((g) => {
                const r = g.m.id === active?.id ? (row ?? g.pieceRows[0]) : g.pieceRows[0];
                const firstUnready = g.pieceRows.find((pr) => !pr.ready) ?? g.pieceRows.find((pr) => pr.status);
                const displayStatus = r.status || firstUnready?.status || "";
                const groupReady = g.pieceRows.every((pr) => pr.ready);
                const pieceCount = g.pieces.length;
                const memberQty = g.pieces.length > 0 ? g.pieces.reduce((sum, p) => sum + p.quantity, 0) : r.m.quantity;
                const mode = r.piece?.personalization?.mode ?? r.m.personalization.mode;
                const placement = r.piece?.placementId || r.m.placementId;
                return (
                <motion.button
                  key={r.m.id}
                  className={styles.member}
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.16 }}
                  aria-pressed={r.m.id === active?.id}
                  onClick={() => choose(r.m.id)}
                >
                  {thumb(r)}
                  <span>
                    <strong>
                      {label(r.m)}
                      {pieceCount > 1 && ` · ${t("pieceCount", { count: pieceCount })}`}
                    </strong>
                    <small>
                      {r.spec && r.spec + " · "}{t("quantity", { count: memberQty })}
                    </small>
                    <small className={styles.memberMeta}>
                      {(r.m.personalName || r.m.roleLabel) &&
                        roleName(r.m.roleId) + " · "}
                      {!r.issue && placementName(placement, lang)}
                    </small>
                    {displayStatus && <small>{displayStatus}</small>}
                    {!displayStatus && groupReady && r.target && (
                      <small className={styles.memberMeta}>
                        {t("configured")} ·{" "}
                        {t(
                          mode === "shared"
                            ? "shared"
                            : mode === "text"
                              ? "names"
                              : "independent",
                        )}
                      </small>
                    )}
                    {displayStatus && mode !== "shared" && (
                      <small>
                        {t(
                          mode === "text"
                            ? "names"
                            : "independent",
                        )}
                      </small>
                    )}
                  </span>
                </motion.button>
                );
              })}
            </AnimatePresence>
          </div>
          <button
            className={styles.add}
            onClick={() => setPanel("recipient")}
            disabled={members.length >= 30}
          >
            <UserRoundPlus />
            {t("add")}
          </button>
          {active && (
            <div className={styles.memberActions}>
              <button onClick={() => setPanel("edit")}>
                <Pencil />
                {t("edit")}
              </button>
              <button onClick={() => setPanel("configure")}>
                <Shirt />
                {t("configure")}
              </button>
              {row?.issue==="calibrationChanged" && <button className={styles.primary} onClick={()=>setPanel("calibration")}>{t("updateCalibration")}</button>}
              {permitted && row?.target && <button className={styles.primary} onClick={addPersonal}><Plus />{t("addPersonal")}</button>}
              {!s.layers.length && (activePiece?.previousPersonalization ?? active.previousPersonalization) && !policyChanged && <button onClick={()=>{
                const prevPers = activePiece?.previousPersonalization ?? active.previousPersonalization!;
                const ctx = pieceAsMember(active, activePiece);
                change(s=>({...s,layers:structuredClone(memberArt(s.layers,{...ctx,personalization:prevPers}))}));
              }}>{t("useSavedArtwork")}</button>}
              {(activePiece?.previousPersonalization ?? active.previousPersonalization) && permitted && permitsPersonalization(template,{...active,personalization:(activePiece?.previousPersonalization ?? active.previousPersonalization)!}) &&
                <button onClick={()=>{
                  if(!window.confirm(t("switchConfirm"))) return;
                  const prevPers = (activePiece?.previousPersonalization ?? active.previousPersonalization)!;
                  if (activePiece) {
                    updatePiece(activePiece.id, { personalization: prevPers, previousPersonalization: activePiece.personalization });
                  } else {
                    update({...active,personalization:prevPers,previousPersonalization:active.personalization});
                  }
                  setIndividual(prevPers.mode !== "shared");
                }}>{t("restorePersonal")}</button>}
              {permitted ? (
                <button onClick={() => setPanel("personalize")}>
                  <Sparkles />
                  {activePiece ? t("personalizePiece") : t("personalize")}
                </button>
              ) : template?.designMode === "adjusted" ? null : (
                <p>{t("policy")}</p>
              )}
            </div>
          )}
          {physical && <fieldset className={styles.areaPicker}>
            <legend>{t("printAreas")}</legend>
            <div className={styles.chips}>{physicalRow?.areas.map(area => area.piece && (
              <button type="button" key={area.piece.placementId} aria-pressed={activePiece?.placementId === area.piece.placementId}
                onClick={() => selectArea(area.piece!)}>{placementName(area.piece.placementId, lang) || area.piece.placementId}
                {area.art.length > 0 && <Check aria-label={t("areaDesigned")} size={15}/>}</button>
            ))}</div>
            {availableAreas.length > 0 && <select aria-label={t("addArea")} value="" disabled={policyChanged} onChange={e => addArea(e.target.value)}>
              <option value="">{t("addArea")}</option>
              {availableAreas.map(target => <option key={target.placementId} value={target.placementId}>
                {placementName(target.placementId, lang) || target.placementId}</option>)}
            </select>}
            {configuredAreas.length > 1 && <button type="button" disabled={policyChanged} onClick={removeArea}>{t("removeArea")}</button>}
          </fieldset>}
          {row?.target && activeMemberView && (
            <details className={styles.quick} key={active.id + "-" + (activePiece?.id || "legacy")}>
              <summary>{t("quick")}</summary>
              <ProductPicker
                quick
                m={activeMemberView}
                products={products}
                template={template}
                hidePlacements={!!physical}
                onChange={updateActivePieceFromMemberView}
                more={store.more}
                cursor={store.cursor}
                maxQty={maxQty}
                minQty={Math.max(1, (role?.minQuantity ?? 1) - roleCount)}
              />
            </details>
          )}
        </aside>
        {row?.target && activeMemberView ? (
          <DesignWorkbench
            transform={editingOtherMaster ? {scale:1,x:0,y:0} : activePiece ? pieceTransform(activePiece) : memberTransform(active)}
            fitLayers={memberSourceArt(s.layers, activeMemberView)}
            onMemberFit={!editingOtherMaster && (!template || ["adjusted","individual"].includes(template.designMode || "shared")) ?
              fitting => {
                if (activePiece) updatePiece(activePiece.id, { fitting, scaleMultiplier: 1 });
                else update({...active, fitting, scaleMultiplier:1});
              } : undefined}
            sharedScope={!isOwn}
            layers={isOwn && personalCanvas && activePersonalization.mode==="text" ? activePersonalization.personalLayers || [] : isOwn ? memberSourceArt(s.layers, activeMemberView) : s.layers}
            personalOnly={isOwn && personalCanvas}
            memberName={active.personalName}
            backdrop={isOwn && personalCanvas && activePersonalization.mode==="text" ? memberArt(s.layers,{...activeMemberView,personalization:{...activePersonalization,personalLayers:[]}}) : undefined}
            scope={
              s.id +
              "/" +
              active.id +
              "/" +
              (activePiece?.id || "legacy") +
              "/" +
              (isOwn ? activePersonalization.mode : "shared") +
              "/" +
              activeMemberView.placementId +
              "/" +
              activeMemberView.variantDocId
            }
            focusLayer={focusLayer}
            target={row.target}
            editable={!policyChanged}
            onChange={updateArt}
            onError={(kind) => store.setError(t(kind || "error"))}
            heading={
              isOwn
                ? t(
                    activePersonalization.mode === "text"
                      ? "names"
                      : "independent",
                  ) +
                  " · " +
                  label(active)
                : t("shared") + " · " + label(active)
            }
            subheading={
              (row.p?.[("name_" + lang) as "name_en"] || "") +
              " · " +
              (placementName(activeMemberView.placementId, lang) || t("placement"))
            }
            darkProduct={!!row.v && /^#(?:[0-7][\da-f]){3}$/i.test(row.v.color)}
            productNavigator={
              active && memberProducts.length > 0 ? (
                <div className={styles.canvasProductNav} aria-label={t("memberProductsNamed", { name: label(active) })}>
                  <div className={styles.canvasProductNavHeader}>
                    <Package />
                    <span>{t("memberProductsNamed", { name: label(active) })}</span>
                    <b>{memberProducts.length}</b>
                  </div>
                  <div className={styles.canvasProductList}>
                    {memberProducts.map((piece) => {
                      const productRow = memberGroups.find(g => g.m.id === active.id)!.pieceRows.find(r => r.piece?.id === piece.id)!;
                      const {p, v, target: pieceTarget, art: pieceLayers} = productRow;
                      const blockingCode = productRow.areas.find(area => area.blockingCode)?.blockingCode;
                      const isSelected = (activePiece?.id ?? activePieceId) === piece.id;
                      const modeLabel = productRow.areas.length > 1 ? t("areaCount", {count: productRow.areas.length}) :
                        piece.personalization?.mode === "independent"
                          ? t("independent")
                          : piece.personalization?.mode === "text"
                            ? t("names")
                            : t("shared");
                      const subLabel = [
                        v ? colorName(v, lang, "") : "",
                        v?.model?.[lang] || (piece.size && /^standard$/i.test(piece.size) ? t("oneSize") : piece.size),
                      ]
                        .filter(Boolean)
                        .join(" · ");
                      return (
                        <div
                          key={piece.id}
                          className={`${styles.canvasProductItemWrap} ${isSelected ? styles.selected : ""}`}
                        >
                          <button
                            type="button"
                            className={styles.canvasProductItem}
                            aria-pressed={isSelected}
                            onClick={() => selectPiece(piece.id)}
                            title={
                              (p?.[("name_" + lang) as "name_en"] || t("product")) +
                              (blockingCode ? ` — ${t(blockingCode)}` : "")
                            }
                          >
                            <div className={styles.canvasProductThumb}>
                              {pieceTarget ? (
                                <ProductSurface target={pieceTarget} layers={pieceLayers} />
                              ) : v?.presentationImage ? (
                                <img src={v.presentationImage} alt="" />
                              ) : (
                                <Shirt />
                              )}
                            </div>
                            <div className={styles.canvasProductMeta}>
                              <strong>{p?.[("name_" + lang) as "name_en"] || t("product")}</strong>
                              {blockingCode ? (
                                <small>{t(blockingCode)}</small>
                              ) : (
                                subLabel && <small>{subLabel}</small>
                              )}
                              <em className={styles.canvasProductMode}>{modeLabel}</em>
                            </div>
                          </button>
                          <button
                            type="button"
                            className={styles.canvasRemoveProduct}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (window.confirm(t("removeProductConfirm"))) {
                                removeProductFromMember(piece.id);
                              }
                            }}
                            title={t("remove")}
                            aria-label={t("remove")}
                          >
                            <Minus />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className={styles.canvasAddProduct}
                    onClick={openAddProductModal}
                    title={t("addProduct")}
                  >
                    <Plus />
                    <span>{t("addProduct")}</span>
                  </button>
                </div>
              ) : undefined
            }
            resetControls={
              (() => {
                const noShared = s.layers.length === 0;
                const pieceIsShared = !configuredAreas.some(hasAreaEdits);
                const anyNonShared = members.some((m) =>
                  memberPieces(m).flatMap(pieceAreas).some(hasAreaEdits),
                );
                const disableOne = noShared || policyChanged || pieceIsShared;
                const disableAll = noShared || policyChanged || !anyNonShared;
                const reasonOne = noShared
                  ? t("resetDisabledNoShared")
                  : policyChanged
                    ? t("resetDisabledPolicy")
                    : pieceIsShared
                      ? t("resetDisabledAlreadyShared")
                      : t("resetPiece");
                const reasonAll = noShared
                  ? t("resetDisabledNoShared")
                  : policyChanged
                    ? t("resetDisabledPolicy")
                    : !anyNonShared
                      ? t("resetDisabledAllShared")
                      : t("resetAll");
                return (
                  <div className={styles.canvasResetButtons}>
                    {activePiece && configuredAreas.length > 1 && <button type="button" className={styles.canvasResetOne}
                      disabled={noShared || policyChanged || !hasAreaEdits(activePiece)} onClick={() => {
                        updatePiece(activePiece.id, resetPrintArea(activePiece)); setIndividual(false);
                      }}><RotateCcw/><span>{t("resetArea")}</span></button>}
                    <button
                      type="button"
                      className={styles.canvasResetOne}
                      onClick={resetPieceToShared}
                      disabled={disableOne}
                      title={reasonOne}
                    >
                      <RotateCcw />
                      <span>{t("resetPiece")}</span>
                    </button>
                    <button
                      type="button"
                      className={styles.canvasResetAll}
                      onClick={resetAllToShared}
                      disabled={disableAll}
                      title={reasonAll}
                    >
                      <RotateCcw />
                      <span>{t("resetAll")}</span>
                    </button>
                  </div>
                );
              })()
            }
          />
        ) : (
          <div className={styles.empty}>
            <div className={styles.emptyMark}>
              {active ? <Shirt /> : <UsersRound />}
            </div>
            <h2>{active ? t("missing") : t("empty")}</h2>
            <p>{active ? label(active) : t("emptyHelp")}</p>
            <button
              className={styles.primary}
              onClick={() => setPanel(active ? "configure" : "recipient")}
            >
              <Plus />
              {t(active ? "product" : "add")}
            </button>
          </div>
        )}
      </div>
      <section className={styles.groupStrip}>
        <div>
          <h2>{t("previewStrip")}</h2>
          <p>
            {t("memberCount", { count: totalMembers })} ·{" "}
            {t("pieceCount", { count: totalPieces })} ·{" "}
            {t("quantity", { count: totalQuantity })} · {t("areaCount", {count: totalAreas})}
            {allPieceRows.length > 0 && allPieceRows.every((r) => r.price) && (
              <> · {t("estimate")} {money(estimated, lang)}</>
            )}
          </p>
        </div>
        <div className={styles.previewList}>
          {rows.map((r) => (
            <button
              key={r.m.id}
              aria-label={label(r.m)}
              aria-pressed={r.m.id === active?.id}
              onClick={() => choose(r.m.id)}
            >
              {thumb(r)}
              <span>{label(r.m)}</span>
            </button>
          ))}
        </div>
        <button
          className={styles.icon}
          title={t("preview")}
          aria-label={t("preview")}
          onClick={openPreview}
        >
          <ArrowUpRight />
        </button>
      </section>
      <AnimatePresence>
        {panel && (
          <StudioDialog
            label={panelTitle}
            onClose={() => {
              setDraftPieceMember(null);
              setPanel("");
            }}
            className={styles.scrim}
          >
            <motion.section
              exit={{ opacity: 0, y: reduceMotion ? 0 : 4 }}
              transition={{ duration: reduceMotion ? 0 : 0.14 }}
              className={[
                styles.sheet,
                ["preview", "review"].includes(panel) ? styles.wide : "",
              ].join(" ")}
              style={
                ["preview", "review"].includes(panel)
                  ? {
                      maxWidth: detailRow
                        ? 760
                        : 80 + Math.min(4, Math.max(allPieceRows.some(r => r.areas.length > 1) ? 2 : 1, rows.length)) * 330,
                    }
                  : undefined
              }
              dir={lang === "ar" ? "rtl" : "ltr"}
            >
              <header>
                <h2>{panelTitle}</h2>
                <button
                  aria-label={t("close")}
                  onClick={() => {
                    setDraftPieceMember(null);
                    setPanel("");
                  }}
                >
                  <X />
                </button>
              </header>
              <div className={styles.sheetBody}>
                {panel === "recipient" && (
                  <div className={styles.roleGrid}>
                    {(template
                      ? template.suggestedRoles.map((r) => r.id)
                      : memberRoles
                    ).map((id) => (
                      <button
                        key={id}
                        disabled={!canAdd(members, id, template)}
                        onClick={() => add(id)}
                      >
                        <UserRound />
                        {roleName(id)}
                        <Plus />
                      </button>
                    ))}
                  </div>
                )}
                {panel === "edit" && active && (
                  <div className={styles.edit}>
                    {!template && (
                      <label>
                        {t("recipient")}
                        <select
                          aria-label={t("recipient")}
                          value={active.roleId}
                          onChange={(e) =>
                            update({
                              ...active,
                              roleId: e.target.value,
                              ...roleDefaults(e.target.value),
                            })
                          }
                        >
                          {memberRoles.map((id) => (
                            <option key={id} value={id}>
                              {roleName(id)}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label>
                      {t("roleLabel")}
                      <input
                        maxLength={100}
                        placeholder={roleName(active.roleId)}
                        value={active.roleLabel}
                        onChange={(e) =>
                          update({ ...active, roleLabel: e.target.value })
                        }
                      />
                    </label>
                    {profileFields}
                    <label>
                      {t("person")}
                      <input
                        maxLength={100}
                        value={active.personalName}
                        onChange={(e) =>
                          update({ ...active, personalName: e.target.value })
                        }
                      />
                    </label>
                    <p>{t("nameHelp")}</p>
                    <div className={styles.chips}>
                      <button
                        disabled={!canAdd(members, active.roleId, template)}
                        onClick={() => add(active.roleId, active)}
                      >
                        <Copy />
                        {t("duplicate")}
                      </button>
                      <button
                        disabled={!canRemove(active, members, template)}
                        onClick={() => {
                          change((s) => ({
                            ...s,
                            members: s.members.filter(
                              (m) => m.id !== active.id,
                            ),
                          }));
                          choose("");
                          setPanel("");
                        }}
                      >
                        <Trash2 />
                        {t("remove")}
                      </button>
                    </div>
                  </div>
                )}
                {panel === "configure" && active && activeMemberView && (
                  <div className={styles.edit}>
                    {profileFields}
                    <ProductPicker
                      m={activeMemberView}
                      products={products}
                      template={template}
                      cursor={store.cursor}
                      more={store.more}
                      maxQty={maxQty}
                      minQty={Math.max(1, (role?.minQuantity ?? 1) - roleCount)}
                      hidePlacements={!!physical}
                onChange={updateActivePieceFromMemberView}
                    />
                  </div>
                )}
                {panel === "addProduct" && active && draftPieceMember && (
                  <div className={styles.edit}>
                    <ProductPicker
                      m={draftPieceMember}
                      products={products}
                      template={template}
                      cursor={store.cursor}
                      more={store.more}
                      maxQty={Math.max(1, 30 - roleCount)}
                      minQty={1}
                      onChange={setDraftPieceMember}
                    />
                  </div>
                )}
                {panel === "personalize" && active && permitted && (
                  <div className={styles.edit}>
                    <strong>
                      {label(active)}
                      {row?.p && ` · ${row.p[("name_" + lang) as "name_en"]}`}
                    </strong>
                    {row?.target && <button className={styles.primary} onClick={addPersonal}>{t("addPersonal")}</button>}
                    <div className={styles.policy}>
                      {(["shared", "text", "independent"] as const)
                        .filter(
                          (mode) =>
                            mode !== "independent" ||
                            template?.designMode !== "personalized",
                        )
                        .map((mode) => (
                          <button
                            key={mode}
                            aria-pressed={activePersonalization.mode === mode}
                            onClick={() => setPolicy(mode)}
                          >
                            {t(
                              mode === "shared"
                                ? "reset"
                                : mode === "text"
                                  ? "names"
                                  : "independent",
                            )}
                          </button>
                        ))}
                    </div>
                    {activePersonalization.mode === "text" ? (
                      <>
                        <p>{t("textHelp")}</p>

                        {s.layers
                          .filter((o) =>
                            ["text", "textbox", "i-text"].includes(o.type),
                          )
                          .map((o) => (
                            <div key={o.id} className={styles.nameLayer}>
                              <label>
                                {o.text}
                                <input
                                  value={
                                    (activePersonalization.mode === "text"
                                      ? activePersonalization.values[o.id]
                                      : undefined) ?? o.text
                                  }
                                  maxLength={240}
                                  onChange={(e) => {
                                    if (activePersonalization.mode === "text") {
                                      const values: Record<string, string> = {
                                        ...activePersonalization.values,
                                        [o.id]: e.target.value,
                                      };
                                      const next = { ...activePersonalization, values };
                                      if (activePiece) updatePiece(activePiece.id, { personalization: next });
                                      else update({ ...active, personalization: next });
                                      setIndividual(true);
                                    }
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                disabled={!active.personalName.trim()}
                                onClick={() => {
                                  if (activePersonalization.mode === "text") {
                                    const next = {
                                      ...activePersonalization,
                                      values: {
                                        ...activePersonalization.values,
                                        [o.id]: active.personalName,
                                      },
                                    };
                                    if (activePiece) updatePiece(activePiece.id, { personalization: next });
                                    else update({ ...active, personalization: next });
                                  }
                                }}
                              >
                                {t("insertName")}
                              </button>
                              <label>
                                {t("nameWeight")}
                                <select
                                  aria-label={t("nameWeight")}
                                  value={
                                    activePersonalization.mode === "text"
                                      ? activePersonalization.weights?.[
                                          o.id
                                        ] || ""
                                      : ""
                                  }
                                  onChange={(e) => {
                                    if (activePersonalization.mode !== "text")
                                      return;
                                    const weights = {
                                      ...activePersonalization.weights,
                                    };
                                    if (
                                      e.target.value === "normal" ||
                                      e.target.value === "bold"
                                    )
                                      weights[o.id] = e.target.value;
                                    else delete weights[o.id];
                                    const next = { ...activePersonalization, weights };
                                    if (activePiece) updatePiece(activePiece.id, { personalization: next });
                                    else update({ ...active, personalization: next });
                                  }}
                                >
                                  <option value="">{t("fromShared")}</option>
                                  <option value="normal">
                                    {t("weightNormal")}
                                  </option>
                                  <option value="bold">
                                    {t("weightBold")}
                                  </option>
                                </select>
                              </label>
                              <label>
                                {t("nameColor")}
                                <input
                                  type="color"
                                  value={
                                    (activePersonalization.mode === "text" &&
                                      activePersonalization.colors?.[o.id]) ||
                                    (/^#[0-9a-f]{6}$/i.test(o.fill)
                                      ? o.fill
                                      : "#000000")
                                  }
                                  onChange={(e) => {
                                    if (activePersonalization.mode === "text") {
                                      const next = {
                                        ...activePersonalization,
                                        colors: {
                                          ...activePersonalization.colors,
                                          [o.id]: e.target.value,
                                        },
                                      };
                                      if (activePiece) updatePiece(activePiece.id, { personalization: next });
                                      else update({ ...active, personalization: next });
                                    }
                                  }}
                                />
                              </label>
                            </div>
                          ))}
                        {activeMemberView && needsTextReview(s.layers, activeMemberView) && (
                          <p role="status">{t("nameCheck")}</p>
                        )}
                      </>
                    ) : (
                      <p>{t(activePersonalization.mode==="shared"?"policy_shared":"detachedHelp")}</p>
                    )}
                  </div>
                )}
                {panel==="calibration" && row?.target && row.v && activeMemberView && <CalibrationReview label={label(row.m)} target={row.target} layers={row.art}
                  compatible={canReviewCalibration(activeMemberView,s.layers,row.v,row.target)} onAccept={()=>{
                    const refUpdate = selectionReference(row.v!, row.target!);
                    if (activePiece) updatePiece(activePiece.id, refUpdate);
                    else update({...row.m,...refUpdate});
                    store.setError("");setPanel("");
                  }}/>} 
                {panel === "drafts" && (
                  <div className={styles.draftList}>
                    {drafts.map((d) => (
                        <Link
                          key={d.id}
                          href={
                            "/" +
                            lang +
                            "/matching-collections/design-studio?draft=" +
                            encodeURIComponent(d.id) +
                            (d.slug
                              ? "&collection=" + encodeURIComponent(d.slug)
                              : "")
                          }
                        >
                          <FolderOpen />
                          {d.title}
                          {d.readOnly && <small>{t("draftReadOnly")}</small>}
                        </Link>
                      ))}
                    {!drafts.length && <p>{t("noDrafts")}</p>}
                  </div>
                )}
                {(panel === "review" || panel === "preview") && (
                  detailRow ? (
                    <div className={styles.reviewGrid} data-detail={true}>
                      {(() => {
                        const r = detailRow;
                        const pieceQty = r.piece?.quantity ?? r.m.quantity;
                        const pieceMode = r.piece?.personalization?.mode ?? r.m.personalization.mode;
                        return (
                          <article key={r.piece?.id || r.m.id}>
                            {r.areas.map(area => <button key={area.target?.placementId || "missing"}
                              className={styles.reviewImage} onClick={() => {
                                choose(r.m.id); setActivePieceId(r.piece?.id || null); if (area.piece) selectArea(area.piece); setPanel("");
                              }}><ProductSurface target={area.target} layers={area.art} />
                                <span>{placementName(area.target?.placementId || "", lang) || t("placement")}{r.areas.length > 1 && area.piece && " · " + t(area.piece.personalization.mode === "text" ? "names" : area.piece.personalization.mode)}</span></button>)}
                            <h3>{label(r.m)}</h3>
                            <p>
                              {r.p?.[("name_" + lang) as "name_en"] || t("missing")}{" "}
                              {r.spec ? `· ${r.spec}` : ""}
                            </p>
                            <p>
                              {t("areaCount", {count: r.areas.length})}{" "}
                              · {t("quantity", { count: pieceQty })}
                            </p>
                            {r.status && <p>{r.status}</p>}
                            {r.areas.length === 1 && <small>
                              {t(
                                pieceMode === "shared"
                                  ? "shared"
                                  : pieceMode === "text"
                                    ? "names"
                                    : "independent",
                              )}
                            </small>}
                          </article>
                        );
                      })()}
                    </div>
                  ) : (
                    <div className={styles.groupedPreviewList}>
                      {memberGroups.map((group) => (
                        <section key={group.m.id} className={styles.memberGroupSection}>
                          <header className={styles.memberGroupHeader}>
                            <h3>{label(group.m)}</h3>
                            <span>{t("pieceCount", { count: group.pieces.length })}</span>
                          </header>
                          <div className={styles.reviewGrid}>
                            {group.pieceRows.map((r) => {
                              const pieceId = r.piece?.id || r.m.id;
                              const pieceQty = r.piece?.quantity ?? r.m.quantity;
                              const pieceMode = r.piece?.personalization?.mode ?? r.m.personalization.mode;
                              return (
                                <article key={pieceId}>
                                  <div className={r.areas.length > 1 ? styles.reviewAreaGrid : undefined}>
                                  {r.areas.map(area => <button key={area.target?.placementId || "missing"}
                                    className={styles.reviewImage} onClick={() => {
                                      if (panel === "preview") setDetail(pieceId);
                                      else { choose(r.m.id); setActivePieceId(pieceId); if (area.piece) selectArea(area.piece); setPanel(""); }
                                    }}>
                                    <ProductSurface target={area.target} layers={area.art} />
                                    <span>{placementName(area.target?.placementId || "", lang) || t("placement")}{r.areas.length > 1 && area.piece && " · " + t(area.piece.personalization.mode === "text" ? "names" : area.piece.personalization.mode)}</span>
                                  </button>)}
                                  </div>
                                  <h4>{r.p?.[("name_" + lang) as "name_en"] || t("missing")}</h4>
                                  <p>{r.spec}</p>
                                  <p>
                                    {t("areaCount", {count: r.areas.length})}{" "}
                                    · {t("quantity", { count: pieceQty })}
                                  </p>
                                  {r.status && <p>{r.status}</p>}
                                  {r.areas.length === 1 && <small>
                                    {t(
                                      pieceMode === "shared"
                                        ? "shared"
                                        : pieceMode === "text"
                                          ? "names"
                                          : "independent",
                                    )}
                                  </small>}
                                  {panel === "review" && r.price && (
                                    <dl>
                                      <div>
                                        <dt>{t("base")}</dt>
                                        <dd>{money(r.price.basePrice, lang)}</dd>
                                      </div>
                                      <div>
                                        <dt>{t("extra")}</dt>
                                        <dd>{money(r.price.totalExtra, lang)}</dd>
                                      </div>
                                      {r.price.breakdown
                                        .filter((b) => b.type !== "base")
                                        .map((b) => (
                                          <div key={b.id}>
                                            <dt>{b.type === "premium_asset" ? t("includedAsset", { name: b.name }) : b.name}</dt>
                                            <dd>{money(b.price, lang)}</dd>
                                          </div>
                                        ))}
                                      <div>
                                        <dt>{t("pieceSubtotal")}</dt>
                                        <dd>{money(r.price.totalPrice * pieceQty, lang)}</dd>
                                      </div>
                                    </dl>
                                  )}
                                </article>
                              );
                            })}
                          </div>
                        </section>
                      ))}
                    </div>
                  )
                )}
                {detailRow && (
                  <nav className={styles.detailNav}>
                    <button onClick={() => setDetail("")}>
                      {t("overview")}
                    </button>
                    {[-1, 1].map((n) => (
                      <button
                        key={n}
                        disabled={allPieceRows.length < 2}
                        onClick={() => {
                          const targetRow =
                            allPieceRows[
                              (allPieceRows.indexOf(detailRow) + n + allPieceRows.length) %
                                allPieceRows.length
                            ];
                          setDetail(targetRow.piece?.id || targetRow.m.id);
                        }}
                      >
                        {t(n < 0 ? "previous" : "nextMember")}
                      </button>
                    ))}
                    <button
                      onClick={() => {
                        choose(detailRow.m.id);
                        if (detailRow.piece) selectPiece(detailRow.piece.id);
                        setPanel("");
                      }}
                    >
                      {t("edit")}
                    </button>
                  </nav>
                )}
                {panel === "review" && (
                  <div className={styles.summary}>
                    <p>{t("checkoutNote")}</p>
                    <p>
                      {t("memberCount", { count: totalMembers })} ·{" "}
                      {t("pieceCount", { count: totalPieces })} ·{" "}
                      {t("quantity", { count: totalQuantity })} · {t("areaCount", {count: totalAreas})}
                    </p>
                    <strong>
                      {allPieceRows.length > 0 && allPieceRows.every((r) => r.price) && (
                        <>
                          {t("estimate")} <b>{money(estimated, lang)}</b>
                        </>
                      )}
                    </strong>
                    {template && <p>{t("policy_" + (template.designMode || "shared"))}</p>}
                    {problem && (
                      <p role="status">
                        {problem === "incomplete" && pieceDiagnostics.length > 0
                          ? t("reviewIssuesSummary", { count: pieceDiagnostics.length })
                          : t(problem)}
                      </p>
                    )}
                    {pieceDiagnostics.map((d, idx) => {
                      const targetRow = allAreaRows.find(
                        (r) =>
                          r.m.id === d.memberId && (!d.placementId || r.piece?.placementId === d.placementId) &&
                          (d.pieceId ? r.piece?.id === d.pieceId : !r.piece),
                      );
                      const memberObj = targetRow?.m ?? members.find((m) => m.id === d.memberId);
                      const productName =
                        targetRow?.p?.[("name_" + lang) as "name_en"] ||
                        products.find((pr) => pr.id === d.productId)?.[("name_" + lang) as "name_en"] ||
                        t("missing");
                      const memberTitle = memberObj ? label(memberObj) : t("other");
                      const messageText =
                        d.code === "bounds" && d.layerReason
                          ? `${placementName(targetRow?.piece?.placementId || targetRow?.m.placementId || "", lang)} · ${t("layerNumber", { count: (d.layerIndex ?? 0) + 1 })} · ${t(d.layerReason)}`
                          : t(d.code);
                      const actionLabel =
                        d.action === "design"
                          ? d.layerId
                            ? t("fixLayer")
                            : t("fixDesign")
                          : d.action === "calibration"
                            ? t("updateCalibration")
                            : d.action === "personalize"
                              ? t("personalizePiece")
                              : t("fixPiece");
                      return (
                        <div
                          className={styles.issue}
                          key={`${d.memberId}-${d.pieceId || "legacy"}-${d.code}-${d.layerId || idx}`}
                        >
                          <strong>
                            {memberTitle} — {productName}
                          </strong>
                          <p>{messageText}</p>
                          <button
                            type="button"
                            onClick={() => {
                              choose(d.memberId);
                              if (d.pieceId) selectPiece(d.pieceId);
                              if (targetRow?.piece) selectArea(targetRow.piece);
                              if (d.action === "design") {
                                const mode =
                                  targetRow?.piece?.personalization?.mode ??
                                  targetRow?.m.personalization.mode ??
                                  "shared";
                                setIndividual(mode !== "shared");
                                if (d.layerId) {
                                  setFocusLayer({ id: d.layerId, request: Date.now() });
                                }
                                setPanel("");
                              } else if (d.action === "calibration") {
                                setPanel("calibration");
                              } else if (d.action === "personalize") {
                                setPanel("personalize");
                              } else {
                                setPanel("configure");
                              }
                            }}
                          >
                            {actionLabel}
                          </button>
                        </div>
                      );
                    })}
                    {store.error && (
                      <div role="status" className={styles.issue}>
                        <p>{store.error}</p>
                        {store.errorTarget?.memberId && (
                          <button
                            onClick={() => {
                              choose(store.errorTarget!.memberId!);
                              if (store.errorTarget!.pieceId) selectPiece(store.errorTarget!.pieceId);
                              if (store.errorTarget!.placementId) setSelectedAreaId(store.errorTarget!.placementId);
                              store.setError("");
                              setPanel("configure");
                            }}
                          >
                            {t("configure")}
                          </button>
                        )}
                        {["NEEDS_REVIEW", "TEMPLATE_STALE", "PRICE_CHANGED"].includes(store.errorCode) && (
                          <button
                            onClick={() => {
                              store.setError("");
                              void store.refresh(true);
                            }}
                          >
                            {t("recheckReview")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
              {panel !== "calibration" && (
                <footer>
                  {panel === "review" ? (
                    <>
                      {problem && (
                        <p role="status" style={{ marginInlineEnd: "auto", fontSize: 13, fontWeight: 600 }}>
                          {pieceDiagnostics.length > 0
                            ? t("reviewIssuesSummary", { count: pieceDiagnostics.length })
                            : t(problem)}
                        </p>
                      )}
                      <button
                        className={styles.primary}
                        disabled={!!problem || store.busy}
                        onClick={() => store.save(true)}
                      >
                        <ShoppingBag />
                        {t("cart")}
                      </button>
                    </>
                  ) : panel === "addProduct" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftPieceMember(null);
                          setPanel("");
                        }}
                      >
                        <X />
                        {t("close")}
                      </button>
                      <button
                        className={styles.primary}
                        disabled={
                          !draftPieceMember?.productId ||
                          !draftPieceMember?.variantDocId ||
                          !draftPieceMember?.size ||
                          !draftPieceMember?.placementId
                        }
                        onClick={confirmAddProduct}
                      >
                        <Plus />
                        {t("addProduct")}
                      </button>
                    </>
                  ) : (
                    <button
                      className={styles.primary}
                      onClick={() => setPanel("")}
                    >
                      <Check />
                      {t("done")}
                    </button>
                  )}
                </footer>
              )}
            </motion.section>
          </StudioDialog>
        )}
      </AnimatePresence>
    </div>
  );
}
