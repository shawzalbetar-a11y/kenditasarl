"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { auth } from "@/lib/firebase";
import { existingGuestUploadToken } from "@/lib/uploadCustomerImage";
import { onAuthStateChanged } from "firebase/auth";
import {
  studioSchema,
  studioLockReason, workspaceFromAccount,
  newMember,
  newPiece,
  memberPieces, pieceAreas, withPieceAreas,
  updateMemberPieces,
  addPieceToMember,
  removePieceFromMember,
  updatePieceInMember,
  expandMemberPieces,
  pieceToMemberView,
  memberPermitsPersonalization,
  hasDuplicatePieceIds,
  chooseProduct,
  memberSelection,
  selectionReference,
  selectionIssue,
  permitsPersonalization,
  allowedProducts,
  type Workspace,
  type Member,
  type Piece,
  type Language,
  type Product,
} from "@/lib/matchingStudio";
import type { MatchingCollectionTemplate } from "@/lib/matchingCollections";

export async function requestJson(url: string, init?: RequestInit) {
  const res = await fetch(url, {cache:"no-store",...init}),
    data = await res.json();
  if (!res.ok) {
    const err = Object.assign(Error(data.error || "error"), data);
    throw err;
  }
  return data;
}
async function authorized() {
  await auth.authStateReady();
  if (!auth.currentUser) throw Error("signIn");
  return {
    "Content-Type": "application/json",
    Authorization: "Bearer " + (await auth.currentUser.getIdToken()),
  };
}
async function catalog(params: Record<string, string>) {
  return requestJson(
    "/api/matching-collections?" +
      new URLSearchParams({ catalog: "1", ...params }),
  );
}
const storageKey = (uid: string, mode: string) =>
  "matching-studio:v2:" + uid + ":" + mode;
function mergeProducts(old: Product[], incoming: Product[]) {
  const map = new Map(old.map((p) => [p.id, p]));
  for (const p of incoming) {
    const prev = map.get(p.id),
      variants = new Map(prev?.variants.map((v) => [v.docId, v]));
    p.variants.forEach((v) => variants.set(v.docId, v));
    map.set(p.id, { ...p, calibrationIssues:{...prev?.calibrationIssues,...p.calibrationIssues}, invalidCalibration:Array.from(new Set([...(prev?.invalidCalibration || []),...(p.invalidCalibration || [])])), variants: Array.from(variants.values()) });
  }
  return Array.from(map.values());
}
async function liveTemplate(id:string | null, slug:string) {
  if (!id && !slug) return null;
  const query = new URLSearchParams(id ? {templateId:id} : {slug});
  const result = await requestJson("/api/matching-collections?studio=1&"+query);
  return result.templates.find((t: MatchingCollectionTemplate)=>id ? t.id===id : t.slug===slug) as MatchingCollectionTemplate | undefined;
}
async function selectedCatalog(ids:string[], members:Member[], general:boolean, previous:Product[]=[]) {
  let options: Product[] = [], cursor="";
  if(general) {
    do {
      const page=await catalog(cursor ? {after:cursor} : {});
      options=mergeProducts(options,page.products);
      cursor=page.nextCursor || "";
    } while(cursor && options.length<previous.length);
  }
  const missing=ids.filter(id=>!options.some(p=>p.id===id));
  const pages=await Promise.all(missing.map(product=>catalog({product})));
  options=mergeProducts(options,pages.flatMap(p=>p.products));
  for(const entry of options) {
    const selected=members.flatMap(m=>expandMemberPieces(m).map(e=>e.piece)).filter(p=>p.productId===entry.id && p.variantDocId);
    const count=previous.find(p=>p.id===entry.id)?.variants.length || 0;
    let p=entry;
    while(p.variantCursor && (p.variants.length<count || selected.some(m=>!p.variants.some(v=>v.docId===m.variantDocId)))) {
      const page=await catalog({product:p.id,variantAfter:p.variantCursor});
      options=mergeProducts(options,page.products);
      const next=options.find(o=>o.id===p.id);
      if(!next || next.variantCursor===p.variantCursor) break;
      p=next;
    }
  }
  return {options,cursor};
}
function observe(s: Workspace, products:Product[], tpl:MatchingCollectionTemplate|null) {
  let commercialChange=false;
  const members=s.members.map(m=>{
    if (m.pieces && m.pieces.length > 0) {
      const observedPieces = m.pieces.map((piece) => {
        const { v } = memberSelection(pieceToMemberView(m, piece), products, tpl);
        if (!v) return piece;
        const offerKey = v.offerKeys?.[piece.size];
        commercialChange ||= !!piece.offerKey && piece.offerKey !== offerKey;
        const observed = pieceAreas(piece).map(area => {
          const {target} = memberSelection(pieceToMemberView(m, area), products, tpl);
          if (!target) return area;
          const same = area.geometryKey ? area.geometryKey === target.geometryKey : area.revision === v.revision;
          return same ? {...area, ...selectionReference(v, target)} : area;
        });
        return withPieceAreas({...piece, offerKey}, observed);
      });
      return updateMemberPieces(m, observedPieces);
    }
    const {v,target}=memberSelection(m,products,tpl);
    if (!v || !target) return m;
    const offerKey=v.offerKeys?.[m.size];
    commercialChange ||= !!m.offerKey && m.offerKey!==offerKey;
    const sameGeometry = m.geometryKey ? target.geometryKey===m.geometryKey : m.revision===v.revision;
    return {...m,offerKey,...(sameGeometry && selectionReference(v,target))};
  });
  return {workspace:{...s,members},commercialChange};
}
export function useWorkspace(slug: string, draftId: string) {
  const t = useTranslations("MatchingStudio"),
    lang = useLocale() as Language;
  const [uid, setUid] = useState<string | null>(null),
    [workspace, setWorkspace] = useState<Workspace | null>(null),
    [template, setTemplate] = useState<MatchingCollectionTemplate | null>(null);
  const [products, setProducts] = useState<Product[]>([]),
    [cursor, setCursor] = useState(""),
    [error, setErrorState] = useState(""),
    [errorCode, setErrorCode] = useState(""),
    [errorTarget, setErrorTarget] = useState<{ memberId?: string; pieceId?: string; placementId?: string } | null>(null),
    [busy, setBusy] = useState(false),
    [attempt, setAttempt] = useState(0);
  const setError = (msg: string) => {
    setErrorState(msg);
    if (!msg) {
      setErrorCode("");
      setErrorTarget(null);
    }
  };
  const [history, setHistory] = useState<{
    back: Workspace[];
    next: Workspace[];
  }>({ back: [], next: [] });
  const current = useRef<Workspace | null>(null),
    loadedKey = useRef(""),
    savedContent = useRef(""),
    saving = useRef(false);
  const refreshFlight=useRef<Promise<boolean> | null>(null), checkedAt=useRef(0);
  const [syncFailure,setSyncFailure]=useState(false);
  const key = storageKey(
    uid || "guest",
    draftId ? "draft/" + draftId : slug ? "set/" + slug : "custom",
  );
  const [locked, setLocked] = useState<{id:string; reason:string; key:string; copyId:string} | null>(null);
  function showLocked(id: string, reason: string) {
    current.current = null;
    loadedKey.current = "";
    setWorkspace(null);
    setHistory({back:[], next:[]});
    setLocked({id, reason, key, copyId:crypto.randomUUID()});
  }
  const translateError = (e: unknown) => {
    const code = e instanceof Error ? e.message : "error";
    const meta = e as {
      checkName?: string;
      memberLabel?: string;
      productTitle?: string;
      size?: string;
    } | null;
    let keyName: string;
    if (code === "NEEDS_REVIEW") {
      if (
        meta?.checkName === "coordinates_digest_mismatch" ||
        meta?.checkName === "print_area_match"
      ) {
        keyName = "calibrationChanged";
      } else if (
        meta?.checkName === "output_bleed_unsupported" ||
        meta?.checkName === "mirror_decision_required" ||
        meta?.checkName === "aspect_ratio_locked" ||
        meta?.checkName === "coordinates_trusted" ||
        meta?.checkName === "missing_face_coordinates" ||
        meta?.checkName === "selected_placements_allowed" ||
        meta?.checkName === "face_enabled"
      ) {
        keyName = "badCalibration";
      } else if (meta?.checkName === "printable_content_required") {
        keyName = "noPrintableContent";
      } else if (meta?.checkName === "object_fits_print_zone") {
        keyName = "bounds";
      } else if (
        meta?.checkName === "sku_color_unavailable" ||
        meta?.checkName === "design_color_mismatch" ||
        meta?.checkName === "sku_phone_variant_not_found" ||
        meta?.checkName === "sku_phone_model_mismatch" ||
        meta?.checkName === "sku_variant_inactive"
      ) {
        keyName = "colorUnavailable";
      } else if (meta?.checkName === "sku_size_unavailable" || meta?.checkName === "sku_stock_exceeded") {
        keyName = "stockChanged";
      } else if (meta?.checkName === "product_unavailable") {
        keyName = "productUnpublished";
      } else {
        keyName = "needsReview";
      }
    } else {
      keyName =
        (
          {
            signIn: "signIn",
            UNAUTHORIZED: "signIn",
            STALE_MASTER_REVISION: "stale",
            TEMPLATE_STALE: "calibrationChanged",
            DESIGN_POLICY: "policyChanged",
            PRICE_CHANGED: "commercialChange",
            PRODUCT_NOT_FOUND: "productUnpublished",
            PRODUCT_NOT_ELIGIBLE: "productUnpublished",
            ROLE_REQUIRED: "roleRestricted",
            ROLE_PLACEMENT: "roleRestricted",
            ROLE_QUANTITY: "limit",
            OUT_OF_STOCK: "stockChanged",
            NO_STOCK: "stockChanged",
            RECIPIENT_ELIGIBILITY: "ineligible",
            PERSONALIZED_TEXT_REVIEW: "nameCheck",
            CALIBRATION: "badCalibration",
            MASK_UNSUPPORTED: "maskUnsupported",
            PHONE_PROCESS_UNSUPPORTED: "phoneProcessUnsupported",
            OUT_OF_BOUNDS: "bounds",
            EMPTY_PRINTABLE_AREA: "noPrintableContent",
            TEMPLATE_NOT_PUBLISHED: "unavailable",
            BUNDLE_LOCKED: "draftLocked",
            BUNDLE_ORDERED: "draftOrdered",
            DRAFT_READY: "draftReady",
            DRAFT_TEMPLATE_MISMATCH: "draftTemplateMismatch",
            DRAFT_VERSION_MISMATCH: "draftVersionMismatch",
            COPY_ID_CONFLICT: "draftCopyConflict",
            FORBIDDEN: "draftForbidden",
            NOT_FOUND: "draftMissing",
            EMPTY_BUNDLE: "incompleteBundle",
            VARIANT_MISMATCH: "colorUnavailable",
            CART_SIZE: "cartSizeExceeded",
            CONVERSION_IN_PROGRESS: "conversionInProgress",
            BUNDLE_ALREADY_CONVERTED: "draftInCart",
            EMPTY_ARTWORK: "emptyArtwork",
            INCOMPLETE_BUNDLE: "incompleteBundle",
            DUPLICATE_PIECE_ID: "duplicatePiece",
            MULTI_PIECE_BUNDLE_CHECKOUT_NOT_READY: "multiPieceCartBlocked",
          } as Record<string, string>
        )[code] || "error";
    }
    const baseMsg = t(keyName);
    const prefix = [meta?.memberLabel, meta?.productTitle].filter(Boolean).join(" · ");
    return prefix ? `${prefix}: ${baseMsg}` : baseMsg;
  };
  useEffect(
    () => onAuthStateChanged(auth, (u) => setUid(u?.uid || "guest")),
    [],
  );
  useEffect(() => {
    if (!uid) return;
    let live = true;
    refreshFlight.current=null;
    checkedAt.current=0;
    setSyncFailure(false);
    setWorkspace(null);
    current.current = null;
    loadedKey.current = "";
    savedContent.current = "";
    setLocked(null);
    setError("");
    (async () => {
      let saved: Workspace | undefined,
        remote: Workspace | undefined,
        legacy = false,
        forkLocal = false;
      const fresh = !draftId && new URLSearchParams(location.search).get("fresh") === "1";
      try {
        const local = !fresh && (sessionStorage.getItem(key) ??
          (uid !== "guest" && !draftId ? sessionStorage.getItem(storageKey("guest", slug ? "set/" + slug : "custom")) : null));
        if (local) {
          const parsed = studioSchema.safeParse(JSON.parse(local));
          if (parsed.success && (!draftId || draftId === parsed.data.id)) saved = parsed.data;
        }
      } catch {}
      // Another tab may have saved and converted even a revision-zero browser cache.
      const accountDraftId = draftId || (uid !== "guest" ? saved?.id : "");
      const account = accountDraftId ? await requestJson(
        "/api/matching-bundles/"+encodeURIComponent(accountDraftId)+"?studio=1",
        {headers:await authorized()},
      ).catch(error=>{
        if (draftId || !saved || error.message!=="NOT_FOUND") throw error;
        forkLocal=saved.revision > 0;
        return null;
      }) : null;
      if (!live) return;
      if (account) {
        const reason = studioLockReason(account.bundle);
        if (reason) {
          showLocked(account.bundle.id, reason);
          return;
        }
        legacy = account.bundle.studioVersion !== 2;
        remote = workspaceFromAccount(account.bundle, account.master.canvasData);
      }
      const conflict = forkLocal ||
        saved &&
        remote &&
        saved.id === remote.id &&
        saved.revision !== remote.revision;
      const restored = conflict
        ? { ...saved!, id: crypto.randomUUID(), revision: 0 }
        : legacy ? remote : saved || remote;
      const tpl = await liveTemplate(restored?.templateId || null,restored?.slug || slug);
      if(tpl===undefined) throw Error("TEMPLATE_NOT_PUBLISHED");
      const ids=Array.from(new Set([...(tpl?.allowedProductIds||[]),...(restored?.members||[]).flatMap(m=>expandMemberPieces(m).map(e=>e.piece.productId)).filter(Boolean)]));
      const {options,cursor:nextCursor}=await selectedCatalog(ids,restored?.members||[],!tpl);
      if (!live) return;
      const initial: Workspace = restored || {
        version: 2,
        id: crypto.randomUUID(),
        revision: 0,
        templateId: tpl?.id ?? null,
        slug: tpl?.slug || "",
        ...(tpl && {policy:tpl.designMode || "shared"}),
        title: tpl?.title[lang] || t("custom"),
        layers: [],
        members: (tpl?.suggestedRoles || [])
          .filter((r) => r.required !== false)
          .map((r) => {
            const m = {
                ...newMember(r.id, r.minQuantity || 1,tpl?.designMode),
                ...(r.gender && { gender: r.gender }),
                ...(r.ageGroup && { ageGroup: r.ageGroup }),
              },
              ids = allowedProducts(tpl, m.roleId);
            const p = options.find(
              (p) => p.id === (r.defaultProductId || ids?.[0]),
            );
            return p ? chooseProduct(m, p, tpl) : m;
          }),
      };
      initial.slug = tpl?.slug || "";
      if (remote && !legacy) savedContent.current = JSON.stringify(remote);
      loadedKey.current = key;
      if (conflict || fresh) sessionStorage.setItem(key, JSON.stringify(initial));
      if (fresh) {
        const url = new URL(location.href);
        url.searchParams.delete("fresh");
        window.history.replaceState(window.history.state, "", url);
      }
      const observed=observe(initial,options,tpl);
      if (draftId && account?.bundle.copySourceId) {
        const resume = storageKey(uid, initial.slug ? "set/"+initial.slug : "custom");
        try {
          const last = JSON.parse(sessionStorage.getItem(resume) || "null");
          if (!last || last.id === account.bundle.copySourceId || last.id === initial.id) {
            sessionStorage.setItem(resume, JSON.stringify(observed.workspace));
          }
        } catch { setError(t("localError")); }
      }
      checkedAt.current=Date.now();
      current.current = observed.workspace;
      setTemplate(tpl);
      setProducts(options);
      setCursor(nextCursor);
      setWorkspace(observed.workspace);
      if(observed.commercialChange) setError(t("commercialChange"));
      setHistory({ back: [], next: [] });
      if (conflict) setError(t("recovered"));
      else if (legacy) setError(t("legacy"));
    })().catch((e) => {
      if (live) setError(translateError(e));
    });
    return () => {
      live = false;
    };
  }, [key, uid, attempt]);
  function persist(s: Workspace) {
    current.current = s;
    setWorkspace(s);
    try {
      const json = JSON.stringify(s);
      sessionStorage.setItem(key, json);
      const resume = storageKey(uid || "guest", s.slug ? "set/"+s.slug : "custom");
      if (key !== resume && JSON.parse(sessionStorage.getItem(resume) || "null")?.id === s.id)
        sessionStorage.setItem(resume, json);
    } catch {
      setError(t("localError"));
    }
  }
  function refresh(force=false):Promise<boolean> {
    const start=current.current, owner=loadedKey.current;
    if(!start || !owner) return Promise.resolve(false);
    if(refreshFlight.current) return refreshFlight.current;
    if(!force && Date.now()-checkedAt.current<3000) return Promise.resolve(!syncFailure);
    const pending=(async()=>{
      if (uid && uid !== "guest" && start.revision > 0) {
        const state = await requestJson("/api/matching-bundles/"+encodeURIComponent(start.id)+"?lifecycle=1", {headers:await authorized()});
        if (current.current?.id !== start.id || loadedKey.current !== owner) return false;
        if (state.lockReason) {
          showLocked(start.id, state.lockReason);
          return false;
        }
      }
      const tpl=await liveTemplate(start.templateId,start.slug);
      if(tpl===undefined) throw Error("TEMPLATE_NOT_PUBLISHED");
      const ids=Array.from(new Set([...(tpl?.allowedProductIds || []),...start.members.flatMap(m=>expandMemberPieces(m).map(e=>e.piece.productId)).filter(Boolean)]));
      const {options,cursor:nextCursor}=await selectedCatalog(ids,start.members,!tpl,products);
      if(loadedKey.current!==owner || !current.current) return false;
      const observed=observe(current.current,options,tpl);
      setProducts(options);setCursor(nextCursor);setTemplate(tpl);setSyncFailure(false);checkedAt.current=Date.now();
      if(JSON.stringify(current.current)!==JSON.stringify(observed.workspace)) persist(observed.workspace);
      if (observed.commercialChange) {
        setError(t("commercialChange"));
        return false;
      }
      if (tpl && observed.workspace.policy !== (tpl.designMode || "shared")) {
        setError(t("policyChanged"));
        return false;
      }
      for (const m of observed.workspace.members) {
        const expanded = expandMemberPieces(m);
        const memberLabel = m.personalName || m.roleLabel || tpl?.suggestedRoles.find((r) => r.id === m.roleId)?.label[lang] || t(m.roleId === "custom" ? "other" : m.roleId);
        if (!memberPermitsPersonalization(tpl, m)) {
          setError(`${memberLabel}: ${t("policyChanged")}`);
          setErrorTarget({ memberId: m.id, pieceId: expanded[0]?.piece.id });
          return false;
        }
        for (const piece of expanded.flatMap(entry => pieceAreas(entry.piece))) {
          const issue = selectionIssue(pieceToMemberView(m, piece), options, tpl);
          if (issue) {
            const prod = options.find((pr) => pr.id === piece.productId);
            const productTitle = prod?.[("name_" + lang) as "name_en"] || "";
            const prefix = [memberLabel, productTitle].filter(Boolean).join(" · ");
            setError(prefix ? `${prefix}: ${t(issue)}` : t(issue));
            setErrorTarget({ memberId: m.id, pieceId: piece.id, placementId: piece.placementId });
            return false;
          }
        }
      }
      setError("");
      return true;
    })().catch(e=>{
      if(loadedKey.current===owner){setSyncFailure(true);setError(translateError(e));}
      return false;
    }).finally(()=>{if(refreshFlight.current===pending)refreshFlight.current=null;});
    refreshFlight.current=pending;
    return pending;
  }
  const liveRefresh=useRef(refresh);liveRefresh.current=refresh;
  useEffect(()=>{
    const resume=()=>{if(document.visibilityState==="visible") void liveRefresh.current(true);};
    const restored = (event: PageTransitionEvent) => { if (event.persisted) resume(); };
    window.addEventListener("pageshow",restored);
    window.addEventListener("focus",resume);document.addEventListener("visibilitychange",resume);
    return ()=>{window.removeEventListener("pageshow",restored);window.removeEventListener("focus",resume);document.removeEventListener("visibilitychange",resume);};
  },[]);
  function change(fn: (s: Workspace) => Workspace) {
    const prev = current.current;
    if (!prev || saving.current || loadedKey.current !== key) return;
    const next = fn(prev);
    if (next === prev) return;
    setHistory((h) => ({ back: [...h.back.slice(-19), prev], next: [] }));
    persist(next);
  }
  function travel(back: boolean) {
    const s = current.current,
      items = back ? history.back : history.next,
      last = items.at(-1);
    if (!s || !last) return;
    setHistory(
      back
        ? { back: items.slice(0, -1), next: [...history.next, s] }
        : { next: items.slice(0, -1), back: [...history.back, s] },
    );
    persist({ ...last, revision: s.revision });
  }
  async function run(action: () => Promise<void>) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    const owner = auth.currentUser?.uid;
    try {
      await action();
    } catch (e) {
      if (auth.currentUser?.uid !== owner) return;
      const code = e instanceof Error ? e.message : "";
      if (current.current && ["BUNDLE_LOCKED","BUNDLE_ALREADY_CONVERTED","BUNDLE_ORDERED","DRAFT_READY","CONVERSION_IN_PROGRESS"].includes(code)) {
        showLocked(current.current.id, code);
        return;
      }
      const meta = e as { memberId?: string; pieceId?: string; placementId?: string } | null;
      setErrorCode(e instanceof Error ? e.message : "error");
      setErrorTarget(meta?.memberId ? { memberId: meta.memberId, pieceId: meta.pieceId, placementId: meta.placementId } : null);
      setErrorState(translateError(e));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  async function save(cart = false) {
    await run(async () => {
      if(cart && !await refresh(true)) return;
      const s = current.current;
      if (!s) return;
      if (hasDuplicatePieceIds(s.members)) throw Error("DUPLICATE_PIECE_ID");
      const headers = await authorized();
      if (savedContent.current !== JSON.stringify(s)) {
        const res = await requestJson("/api/matching-bundles/studio", {
          method: "POST",
          headers,
          body: JSON.stringify(s),
        });
        if (current.current?.id !== s.id || auth.currentUser?.uid !== uid) return;
        const updated = { ...s, revision: res.revision };
        persist(updated);
        savedContent.current = JSON.stringify(updated);
        try {
          sessionStorage.setItem(
            storageKey(uid!, "draft/" + s.id),
            savedContent.current,
          );
        } catch {
          setError(t("localError"));
        }
      }
      else {
        const state = await requestJson("/api/matching-bundles/"+encodeURIComponent(s.id)+"?lifecycle=1", {headers});
        if (state.lockReason) throw Error(state.lockReason);
      }
      if (current.current?.id !== s.id || auth.currentUser?.uid !== uid) return;
      if (cart) {
        const guest = await existingGuestUploadToken();
        await requestJson("/api/matching-bundles/" + s.id + "/add-to-cart", {
          method: "POST",
          headers: {
            ...headers,
            ...(guest ? { "X-Upload-Session": guest } : {}),
            "Idempotency-Key": s.id,
          },
          body: JSON.stringify({ locale: lang }),
        });
        // A draft can be open via its direct link, the collection, or a guest handoff.
        for (const slot of [key, storageKey(uid!, "draft/" + s.id),
          ...[uid!, "guest"].map(owner => storageKey(owner, s.slug ? "set/"+s.slug : "custom"))]) {
          try {
            if (JSON.parse(sessionStorage.getItem(slot) || "null")?.id === s.id) sessionStorage.removeItem(slot);
          } catch { /* The server lifecycle check also covers stale cache entries. */ }
        }
        location.assign("/" + lang + "/cart");
      } else if (draftId && draftId !== s.id) {
        // A legacy import or recovered local revision has its own account document after saving.
        location.replace("/"+lang+"/matching-collections/design-studio?draft="+encodeURIComponent(s.id));
      } else setError(t("saved"));
    });
  }
  async function copyLocked() {
    if (!locked || locked.key !== key || uid !== auth.currentUser?.uid) return;
    await run(async () => {
      const result = await requestJson("/api/matching-bundles/studio", {
        method:"POST", headers:await authorized(), body:JSON.stringify({copyFrom:locked.id, id:locked.copyId}),
      });
      if (auth.currentUser?.uid !== uid) return;
      location.replace("/"+lang+"/matching-collections/design-studio?draft="+encodeURIComponent(result.id));
    });
  }
  async function more(p?: Product) {
    await run(async () => {
      const page = await catalog(
        p
          ? { product: p.id, variantAfter: p.variantCursor || "" }
          : { after: cursor },
      );
      setProducts((prev) => mergeProducts(prev, page.products));
      if (!p) setCursor(page.nextCursor || "");
    });
  }
  async function listDrafts() {
    return (
      await requestJson("/api/matching-bundles?summary=1", {
        headers: await authorized(),
      })
    ).drafts as { id: string; title: string; readOnly: boolean; slug?: string }[];
  }

  // Piece operations for multi-product member support
  function addProductToMember(memberId: string, pieceData?: Partial<Piece>) {
    change((s) => {
      const member = s.members.find((m) => m.id === memberId);
      if (!member) return s;
      const updated = addPieceToMember(member, pieceData);
      return { ...s, members: s.members.map((m) => (m.id === memberId ? updated : m)) };
    });
  }

  function selectPiece(memberId: string, pieceId: string) {
    // For now, just ensure the piece is selected in the workspace
    // The UI will use activePieceId to determine which piece to display
    change((s) => s);
  }

  function updatePiece(memberId: string, pieceId: string, updates: Partial<Piece>) {
    change((s) => {
      const member = s.members.find((m) => m.id === memberId);
      if (!member) return s;
      const updated = updatePieceInMember(member, pieceId, updates);
      return { ...s, members: s.members.map((m) => (m.id === memberId ? updated : m)) };
    });
  }

  function removeProductFromMember(memberId: string, pieceId: string) {
    change((s) => {
      const member = s.members.find((m) => m.id === memberId);
      if (!member) return s;
      const updated = removePieceFromMember(member, pieceId);
      return { ...s, members: s.members.map((m) => (m.id === memberId ? updated : m)) };
    });
  }

  function getMemberProducts(memberId: string): Piece[] {
    const member = workspace?.members.find((m) => m.id === memberId);
    if (!member) return [];
    return memberPieces(member);
  }

  function duplicateProduct(memberId: string, pieceId: string) {
    change((s) => {
      const member = s.members.find((m) => m.id === memberId);
      if (!member) return s;
      const pieces = memberPieces(member);
      const sourcePiece = pieces.find((p) => p.id === pieceId);
      if (!sourcePiece) return s;
      // Create duplicate with new ID
      const duplicate: Piece = {
        ...sourcePiece,
        id: crypto.randomUUID(),
        quantity: 1,
      };
      const updated = addPieceToMember(member, duplicate);
      return { ...s, members: s.members.map((m) => (m.id === memberId ? updated : m)) };
    });
  }

  return {
    refresh,
    locked: locked?.key === key ? locked : null,
    copyLocked,
    startFresh: () => location.replace("/"+lang+"/matching-collections/design-studio?fresh=1"),
    syncFailure,
    workspace,
    template,
    products,
    history,
    change,
    travel,
    save,
    more,
    cursor,
    busy,
    error,
    errorCode,
    errorTarget,
    setError,
    translateError,
    listDrafts,
    retry: () => setAttempt((n) => n + 1),
    // Piece operations for multi-product member support
    addProductToMember,
    selectPiece,
    updatePiece,
    removeProductFromMember,
    getMemberProducts,
    duplicateProduct,
  };
}
