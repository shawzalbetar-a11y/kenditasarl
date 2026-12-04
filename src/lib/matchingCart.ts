import { normalizeSize } from "./colorTranslations";
import type { MatchingCollectionTemplate } from "./matchingCollections";

export type CartItemRecord = {
  id: string;
  product_id: string;
  product_name?: string;
  title?: string;
  variant_id?: string;
  variant_doc_id?: string;
  color?: string;
  size?: string;
  sku?: string;
  quantity: number;
  unit_price: number;
  unit_minor?: number;
  maxStock?: number;
  imageUrl?: string;
  preview_image_url?: string | null;
  blank_images?: Record<string, string>;
  blank_image_url?: string | null;
  design_id?: string | null;
  design_type?: string;
  canvas_json?: string | null;
  production_snapshot?: string | null;
  selected_placement_ids?: string[];
  placement_mode?: string | null;
  placement_name?: string | null;
  product_family?: string;
  brand_id?: string;
  model_id?: string;
  brand_name?: string;
  model_name?: string;
  case_type?: string;
  material?: string;
  print_method?: string | null;
  color_name?: string;
  colorName?: string;
  bundle_id?: string;
  bundle_item_id?: string;
  bundle_title?: string;
  bundle_template_id?: string;
  bundle_member_id?: string;
  bundle_role_id?: string;
  bundle_personalization_mode?: "shared" | "text" | "independent";
  bundle_member_index?: number;
  bundle_piece_index?: number;
  role_label?: string;
  created_at?: unknown;
  [key: string]: any;
};

export type CartMemberGroup = {
  memberKey: string;
  memberId: string;
  roleId?: string;
  label: string;
  orderIndex: number;
  pieces: CartItemRecord[];
};

export type CartMatchingGroup = {
  bundleId: string;
  title: string;
  templateId?: string;
  members: CartMemberGroup[];
  items: CartItemRecord[];
  memberCount: number;
  pieceCount: number;
  totalQuantity: number;
  subtotal: number;
  hasMultiProductMember: boolean;
};

export type GroupedCartView = {
  groups: CartMatchingGroup[];
  standalone: CartItemRecord[];
};

export function groupCartItems(items: CartItemRecord[]): GroupedCartView {
  const standalone: CartItemRecord[] = [];
  const byBundle = new Map<string, CartItemRecord[]>();

  for (const item of items) {
    if (item.bundle_id) {
      const list = byBundle.get(item.bundle_id);
      if (list) list.push(item);
      else byBundle.set(item.bundle_id, [item]);
    } else {
      standalone.push(item);
    }
  }

  const groups: CartMatchingGroup[] = [];
  for (const [bundleId, groupItems] of Array.from(byBundle.entries())) {
    const memberMap = new Map<string, CartMemberGroup>();
    groupItems.forEach((item, idx) => {
      const memberId = item.bundle_member_id || item.bundle_item_id || item.id;
      const memberKey = item.bundle_member_id
        ? `m:${item.bundle_member_id}`
        : item.role_label
          ? `r:${item.role_label}:${item.bundle_item_id || item.id}`
          : `i:${item.bundle_item_id || item.id}`;
      const existing = memberMap.get(memberKey);
      const memberIdx =
        typeof item.bundle_member_index === "number" ? item.bundle_member_index : idx;
      if (existing) {
        existing.pieces.push(item);
        if (memberIdx < existing.orderIndex) existing.orderIndex = memberIdx;
      } else {
        memberMap.set(memberKey, {
          memberKey,
          memberId,
          roleId: item.bundle_role_id,
          label: item.bundle_member_name || item.role_label || "",
          orderIndex: memberIdx,
          pieces: [item],
        });
      }
    });

    const members = Array.from(memberMap.values()).sort(
      (a, b) => a.orderIndex - b.orderIndex,
    );
    for (const m of members) {
      m.pieces.sort(
        (a, b) =>
          (typeof a.bundle_piece_index === "number" ? a.bundle_piece_index : 9999) -
          (typeof b.bundle_piece_index === "number" ? b.bundle_piece_index : 9999),
      );
    }

    const title =
      groupItems.find((i) => typeof i.bundle_title === "string" && i.bundle_title.trim())
        ?.bundle_title || "";
    const templateId = groupItems.find((i) => i.bundle_template_id)?.bundle_template_id;
    const totalQuantity = groupItems.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
    const subtotal = groupItems.reduce(
      (sum, i) => sum + (Number(i.unit_price) || 0) * (Number(i.quantity) || 0),
      0,
    );

    groups.push({
      bundleId,
      title,
      templateId,
      members,
      items: groupItems,
      memberCount: members.length,
      pieceCount: groupItems.length,
      totalQuantity,
      subtotal,
      hasMultiProductMember: members.some((m) => m.pieces.length > 1),
    });
  }

  return { groups, standalone };
}

export function hasMultiProductMemberInCart(items: CartItemRecord[]): boolean {
  return groupCartItems(items).groups.some((g) => g.hasMultiProductMember);
}

export function getCartSkuDemand(
  allItems: CartItemRecord[],
  productId: string,
  variantDocId: string | undefined,
  size: string | undefined,
): number {
  const normSize = normalizeSize(size || "");
  return allItems.reduce((sum, item) => {
    if (item.product_id !== productId) return sum;
    const itemVar = item.variant_doc_id || item.variant_id || "";
    if (variantDocId && itemVar && itemVar !== variantDocId) return sum;
    const itemSize = normalizeSize(item.size || "");
    if (normSize && itemSize && itemSize !== normSize) return sum;
    return sum + (Number(item.quantity) || 0);
  }, 0);
}

export function canRemoveBundlePiece(
  groupItems: CartItemRecord[],
  targetItem: CartItemRecord,
  template?: MatchingCollectionTemplate | null,
): { allowed: boolean; reason?: "roleRequired" | "minQuantity" } {
  if (!template || !template.publicationStatus) {
    return { allowed: true };
  }
  const roleId = targetItem.bundle_role_id;
  if (!roleId) return { allowed: true };
  const role = template.suggestedRoles.find((r) => r.id === roleId);
  if (!role) return { allowed: true };

  const memberId = targetItem.bundle_member_id || targetItem.bundle_item_id || targetItem.id;
  const sameMemberPieces = groupItems.filter(
    (i) => (i.bundle_member_id || i.bundle_item_id || i.id) === memberId,
  );
  // Removing one piece from a multi-piece member leaves the member intact with remaining pieces.
  if (sameMemberPieces.length > 1) {
    return { allowed: true };
  }

  const minQty = role.minQuantity ?? (role.required === false ? 0 : 1);
  if (minQty <= 0 && role.required === false) {
    return { allowed: true };
  }

  const remainingForRole = groupItems.filter(
    (i) =>
      i.id !== targetItem.id &&
      (i.bundle_role_id ? i.bundle_role_id === roleId : false),
  );
  const remainingMemberIds = new Set(
    remainingForRole.map((i) => i.bundle_member_id || i.bundle_item_id || i.id),
  );
  if (role.required !== false && remainingMemberIds.size === 0) {
    return { allowed: false, reason: "roleRequired" };
  }
  const remainingQty = remainingForRole.reduce(
    (sum, i) => sum + (Number(i.quantity) || 0),
    0,
  );
  if (remainingQty < minQty) {
    return { allowed: false, reason: "minQuantity" };
  }
  return { allowed: true };
}

export function canChangeBundlePieceQuantity(
  groupItems: CartItemRecord[],
  targetItem: CartItemRecord,
  delta: number,
  maxStock: number,
  allCartItems: CartItemRecord[],
  template?: MatchingCollectionTemplate | null,
): { allowed: boolean; reason?: "minOne" | "maxStock" | "minQuantity" | "maxQuantity" } {
  const nextQty = (Number(targetItem.quantity) || 1) + delta;
  if (nextQty < 1) return { allowed: false, reason: "minOne" };

  if (delta > 0) {
    const demand = getCartSkuDemand(
      allCartItems,
      targetItem.product_id,
      targetItem.variant_doc_id || targetItem.variant_id,
      targetItem.size,
    );
    if (demand + delta > maxStock) {
      return { allowed: false, reason: "maxStock" };
    }
  }

  if (template && template.publicationStatus && targetItem.bundle_role_id) {
    const role = template.suggestedRoles.find((r) => r.id === targetItem.bundle_role_id);
    if (role) {
      const memberId = targetItem.bundle_member_id || targetItem.bundle_item_id || targetItem.id;
      const memberPiecesCount = groupItems.filter(
        (i) => (i.bundle_member_id || i.bundle_item_id || i.id) === memberId,
      ).length;
      const minQty = role.minQuantity ?? (role.required === false ? 0 : 1);
      const maxQty = role.maxQuantity ?? 1;
      if (memberPiecesCount <= 1) {
        const roleTotalAfter = groupItems
          .filter((i) => i.bundle_role_id === targetItem.bundle_role_id)
          .reduce((sum, i) => sum + (i.id === targetItem.id ? nextQty : Number(i.quantity) || 0), 0);
        if (delta < 0 && roleTotalAfter < minQty) {
          return { allowed: false, reason: "minQuantity" };
        }
        if (delta > 0 && roleTotalAfter > maxQty) {
          return { allowed: false, reason: "maxQuantity" };
        }
      } else if (delta > 0 && nextQty > 30) {
        return { allowed: false, reason: "maxQuantity" };
      }
    }
  }

  return { allowed: true };
}
