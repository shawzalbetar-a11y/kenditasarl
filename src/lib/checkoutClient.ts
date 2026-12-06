import { existingGuestUploadToken } from "./uploadCustomerImage";
import { auth } from "./firebase";

export type CheckoutProblemDetail = {
  line?: string;
  checkName?: string;
  faceId?: string;
  placementId?: string;
  memberId?: string;
  memberLabel?: string;
  pieceId?: string;
  productId?: string;
  productTitle?: string;
};

export class CheckoutProblem extends Error {
  line?: string;
  checkName?: string;
  faceId?: string;
  placementId?: string;
  memberId?: string;
  memberLabel?: string;
  pieceId?: string;
  productId?: string;
  productTitle?: string;
  constructor(code: string, line?: string, detail?: CheckoutProblemDetail) {
    super(code);
    this.line = line ?? detail?.line;
    this.checkName = detail?.checkName;
    this.faceId = detail?.faceId;
    this.placementId = detail?.placementId;
    this.memberId = detail?.memberId;
    this.memberLabel = detail?.memberLabel;
    this.pieceId = detail?.pieceId;
    this.productId = detail?.productId;
    this.productTitle = detail?.productTitle;
  }
}
export async function checkoutCall(path: string, intent: object) {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) throw new CheckoutProblem("AUTH");
  const guest =
    path === "cart/add" ? await existingGuestUploadToken() : undefined;
  const response = await fetch("/api/" + path, {
    method: "POST",
    headers: {
      ...(guest ? { "X-Upload-Session": guest } : {}),
      Authorization: "Bearer " + (await user.getIdToken()),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(intent),
  });
  const result = await response.json();
  if (!response.ok)
    throw new CheckoutProblem(result.error ?? "UNAVAILABLE", result.line, {
      checkName: result.checkName,
      faceId: result.faceId,
      placementId: result.placementId,
      memberId: result.memberId,
      memberLabel: result.memberLabel,
      pieceId: result.pieceId,
      productId: result.productId,
      productTitle: result.productTitle,
    });
  return result;
}
