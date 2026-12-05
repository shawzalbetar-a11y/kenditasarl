import crypto from "node:crypto";
import fs from "node:fs";
import { parseFirebaseServiceAccountJson } from "./firebaseServiceAccount";

export interface DraftPreviewTokenPayload {
  v: 1;
  productId: string;
  uid: string;
  exp: number;
  nonce: string;
  testMode?: boolean;
}

function resolveSigningSecret(): string {
  const inlineKeyJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
  if (inlineKeyJson) {
    const parsed = parseFirebaseServiceAccountJson(inlineKeyJson);
    if (parsed.ok && parsed.account.privateKey) {
      return crypto.createHash("sha256").update(`draft-preview-v1:${parsed.account.privateKey}`).digest("hex");
    }
  }

  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim().replace(/^["']|["']$/g, "");
  const isVercel = process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);
  const isWindowsPath = Boolean(credPath && (/^[A-Za-z]:[\\/]/.test(credPath) || credPath.startsWith("\\\\")));
  if (credPath && !(isWindowsPath && (isVercel || process.platform !== "win32")) && fs.existsSync(credPath)) {
    try {
      const parsed = parseFirebaseServiceAccountJson(fs.readFileSync(credPath, "utf8"));
      if (parsed.ok && parsed.account.privateKey) {
        return crypto.createHash("sha256").update(`draft-preview-v1:${parsed.account.privateKey}`).digest("hex");
      }
    } catch {
      // Ignore read failure and fall through
    }
  }

  const fallbackEnv = process.env.ADMIN_PREVIEW_SECRET?.trim() || process.env.CLOUDINARY_API_SECRET?.trim() || "";
  if (!fallbackEnv) {
    throw new Error("draft_preview_secret_unavailable");
  }
  return crypto.createHash("sha256").update(`draft-preview-v1:${fallbackEnv}`).digest("hex");
}

function toBase64Url(buf: Buffer | string): string {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(str: string): Buffer {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  return Buffer.from(padded, "base64");
}

export function signDraftPreviewToken(params: {
  productId: string;
  uid: string;
  ttlMs?: number;
  testMode?: boolean;
}): string {
  const secret = resolveSigningSecret();
  const payload: DraftPreviewTokenPayload = {
    v: 1,
    productId: String(params.productId || "").trim(),
    uid: String(params.uid || "").trim(),
    exp: Date.now() + (params.ttlMs ?? 2 * 60 * 60 * 1000),
    nonce: crypto.randomBytes(8).toString("hex"),
    ...(params.testMode ? { testMode: true } : {}),
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", secret).update(encodedPayload).digest();
  return `${encodedPayload}.${toBase64Url(sig)}`;
}

export function verifyDraftPreviewToken(
  token: string,
  expectedProductId: string,
): { valid: true; payload: DraftPreviewTokenPayload } | { valid: false; reason: string } {
  try {
    const raw = String(token || "").trim();
    const parts = raw.split(".");
    if (parts.length !== 2) return { valid: false, reason: "malformed_token" };
    const [encodedPayload, encodedSig] = parts;
    if (!encodedPayload || !encodedSig) return { valid: false, reason: "malformed_token" };

    const secret = resolveSigningSecret();
    const expectedSig = crypto.createHmac("sha256", secret).update(encodedPayload).digest();
    const actualSig = fromBase64Url(encodedSig);
    if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
      return { valid: false, reason: "invalid_signature" };
    }

    const parsed = JSON.parse(fromBase64Url(encodedPayload).toString("utf8")) as DraftPreviewTokenPayload;
    if (parsed?.v !== 1 || !parsed.productId || !parsed.uid || typeof parsed.exp !== "number") {
      return { valid: false, reason: "invalid_payload" };
    }
    if (parsed.productId !== String(expectedProductId || "").trim()) {
      return { valid: false, reason: "product_mismatch" };
    }
    if (Date.now() > parsed.exp) {
      return { valid: false, reason: "token_expired" };
    }
    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, reason: "verification_error" };
  }
}
