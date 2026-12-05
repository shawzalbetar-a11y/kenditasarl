import fs from "node:fs";
import { applicationDefault, cert, getApps, initializeApp, type App, type ServiceAccount } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { v2 as cloudinary } from "cloudinary";
import {
  parseFirebaseServiceAccountJson,
  type ParsedServiceAccount,
  type ServiceAccountParseResult,
} from "./firebaseServiceAccount";
import { logServerError, sanitizeServerError } from "./serverErrorLog";

export {
  logServerError,
  parseFirebaseServiceAccountJson,
  sanitizeServerError,
  type ParsedServiceAccount,
  type ServiceAccountParseResult,
};

export class FirebaseAdminConfigError extends Error {
  readonly code: string;
  readonly reason: string;
  readonly source: string;

  constructor(code: string, reason: string, source: string) {
    super(`${code}:${reason}`);
    this.name = "FirebaseAdminConfigError";
    this.code = code;
    this.reason = reason;
    this.source = source;
  }
}

export type ResolvedFirebaseAdminConfig =
  | { mode: "emulator"; projectId: string }
  | { mode: "service_account"; source: "FIREBASE_SERVICE_ACCOUNT_KEY" | "GOOGLE_APPLICATION_CREDENTIALS"; format: string; projectId: string; account: ParsedServiceAccount }
  | { mode: "adc"; source: "GOOGLE_APPLICATION_CREDENTIALS" | "application_default"; projectId: string };

export function resolveFirebaseAdminConfig(
  env: NodeJS.ProcessEnv = process.env,
  options?: {
    platform?: NodeJS.Platform;
    fileExists?: (filePath: string) => boolean;
    readFile?: (filePath: string) => string;
  },
): ResolvedFirebaseAdminConfig {
  const isVercel = env.VERCEL === "1" || Boolean(env.VERCEL_ENV);
  const platform = options?.platform ?? process.platform;
  const fileExists = options?.fileExists ?? ((p: string) => fs.existsSync(p));
  const readFile = options?.readFile ?? ((p: string) => fs.readFileSync(p, "utf8"));

  const configuredProjectId = (env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || env.GCLOUD_PROJECT || "").trim();
  const isDemo =
    configuredProjectId.startsWith("demo-") ||
    env.ISOLATED_DEV_MODE === "1" ||
    (!isVercel && !configuredProjectId);

  if (isDemo) {
    const demoProjectId = configuredProjectId || "demo-kenditasarla-rules";
    if (!env.FIRESTORE_EMULATOR_HOST || !env.FIREBASE_AUTH_EMULATOR_HOST) {
      throw new Error("isolated_dev_guard: FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST are required in isolated mode");
    }
    return { mode: "emulator", projectId: demoProjectId };
  }

  // 1. Explicit Service Account JSON (Vercel / cloud production env)
  const inlineRaw = env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim() || "";
  if (inlineRaw) {
    const parsed = parseFirebaseServiceAccountJson(inlineRaw);
    if (!parsed.ok) {
      throw new FirebaseAdminConfigError(
        "firebase_admin_credential_invalid",
        parsed.reason,
        "FIREBASE_SERVICE_ACCOUNT_KEY",
      );
    }
    if (configuredProjectId && parsed.account.projectId !== configuredProjectId) {
      throw new FirebaseAdminConfigError(
        "firebase_project_id_mismatch",
        `expected=${configuredProjectId} credential=${parsed.account.projectId}`,
        "FIREBASE_SERVICE_ACCOUNT_KEY",
      );
    }
    return {
      mode: "service_account",
      source: "FIREBASE_SERVICE_ACCOUNT_KEY",
      format: parsed.format,
      projectId: configuredProjectId || parsed.account.projectId,
      account: parsed.account,
    };
  }

  // 2. Local file path via GOOGLE_APPLICATION_CREDENTIALS (never Windows paths inside Vercel/non-Windows)
  const gacPath = (env.GOOGLE_APPLICATION_CREDENTIALS || "").trim().replace(/^["']|["']$/g, "");
  if (gacPath) {
    const isWindowsPath = /^[A-Za-z]:[\\/]/.test(gacPath) || gacPath.startsWith("\\\\");
    if (isWindowsPath && (isVercel || platform !== "win32")) {
      throw new FirebaseAdminConfigError(
        "firebase_windows_path_unsupported",
        "windows_path_in_non_windows_runtime",
        "GOOGLE_APPLICATION_CREDENTIALS",
      );
    }
    if (!fileExists(gacPath)) {
      throw new FirebaseAdminConfigError(
        "firebase_credentials_file_missing",
        "credentials_file_not_found",
        "GOOGLE_APPLICATION_CREDENTIALS",
      );
    }
    const content = readFile(gacPath);
    const parsed = parseFirebaseServiceAccountJson(content);
    if (parsed.ok) {
      if (configuredProjectId && parsed.account.projectId !== configuredProjectId) {
        throw new FirebaseAdminConfigError(
          "firebase_project_id_mismatch",
          `expected=${configuredProjectId} credential=${parsed.account.projectId}`,
          "GOOGLE_APPLICATION_CREDENTIALS",
        );
      }
      return {
        mode: "service_account",
        source: "GOOGLE_APPLICATION_CREDENTIALS",
        format: parsed.format,
        projectId: configuredProjectId || parsed.account.projectId,
        account: parsed.account,
      };
    }

    try {
      const maybeAdc = JSON.parse(content) as { type?: string };
      if (maybeAdc?.type === "authorized_user") {
        return {
          mode: "adc",
          source: "GOOGLE_APPLICATION_CREDENTIALS",
          projectId: configuredProjectId,
        };
      }
    } catch {
      // Fall through to invalid credential error
    }

    throw new FirebaseAdminConfigError(
      "firebase_admin_credential_invalid",
      parsed.reason,
      "GOOGLE_APPLICATION_CREDENTIALS",
    );
  }

  // 3. Fail fast on Vercel when no explicit credentials are configured (avoid ~9s GCE metadata hang)
  if (isVercel) {
    throw new FirebaseAdminConfigError(
      "firebase_admin_credential_missing",
      "FIREBASE_SERVICE_ACCOUNT_KEY_missing_in_vercel",
      "env",
    );
  }

  if (!configuredProjectId) {
    throw new FirebaseAdminConfigError("project_unconfigured", "missing_project_id", "env");
  }

  // 4. Ambient ADC (Cloud Run, GKE, gcloud auth, or unconfigured local dev fail-closed)
  return {
    mode: "adc",
    source: "application_default",
    projectId: configuredProjectId,
  };
}

function app(): App {
  const name = "cloudinary-server";
  const existing = getApps().find((candidate) => candidate.name === name);
  if (existing) return existing;

  let resolved: ResolvedFirebaseAdminConfig;
  try {
    resolved = resolveFirebaseAdminConfig();
  } catch (err) {
    logServerError("firebase_admin_init", err, {
      runtime: process.env.VERCEL === "1" || process.env.VERCEL_ENV ? "vercel" : process.platform,
      hasInlineKey: Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim()),
      hasGacEnv: Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()),
      hasProjectId: Boolean((process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT)?.trim()),
    });
    throw err;
  }

  if (resolved.mode === "emulator") {
    return initializeApp({ projectId: resolved.projectId }, name);
  }

  if (resolved.mode === "service_account") {
    const serviceAccount: ServiceAccount = {
      projectId: resolved.account.projectId,
      clientEmail: resolved.account.clientEmail,
      privateKey: resolved.account.privateKey,
    };
    try {
      const credential = cert(serviceAccount);
      return initializeApp({ projectId: resolved.projectId, credential }, name);
    } catch (err) {
      const wrapped = new FirebaseAdminConfigError(
        "firebase_admin_cert_invalid",
        sanitizeServerError(err).reason,
        resolved.source,
      );
      logServerError("firebase_admin_cert", wrapped, {
        source: resolved.source,
        format: resolved.format,
      });
      throw wrapped;
    }
  }

  let credential = undefined;
  try {
    credential = applicationDefault();
  } catch {
    // In local unconfigured dev mode without ADC, credential remains undefined.
    // Calls requiring server-side verification will fail-closed with 503.
  }

  return initializeApp({
    projectId: resolved.projectId,
    ...(credential ? { credential } : {}),
  }, name);
}

export function serverAuth() { return getAuth(app()); }

export function serverDb() {
  return getFirestore(app());
}

function isServerCredentialError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof FirebaseAdminConfigError) return true;
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string | number })?.code;

  if (
    typeof msg === "string" && (
      msg.includes("Could not load the default credentials") ||
      msg.includes("default credentials") ||
      msg.includes("The incoming token has expired") ||
      msg.includes("UNAUTHENTICATED") ||
      msg.includes("metadata.google.internal") ||
      msg.includes("Failed to get credentials") ||
      msg.includes("firebase_admin_credential_") ||
      msg.includes("firebase_admin_cert_invalid") ||
      msg.includes("firebase_project_id_mismatch") ||
      msg.includes("firebase_windows_path_unsupported") ||
      msg.includes("firebase_credentials_file_missing")
    )
  ) {
    return true;
  }

  if (
    code === "app/invalid-credential" ||
    code === "auth/invalid-credential" ||
    code === "auth/credential-error" ||
    code === 16 // UNAVAILABLE
  ) {
    return true;
  }

  return false;
}

export async function authorize(request: Request, adminOnly: boolean, allowGuest = true): Promise<string | number> {
  const match = /^Bearer ([^\s]+)$/i.exec(request.headers.get("authorization") || "");
  if (!match) return 401;

  const rawToken = match[1];
  let uid: string;

  try {
    const auth = getAuth(app());
    // Explicit security policy: checkRevoked is ALWAYS true.
    // It is NEVER disabled or downgraded when credentials are absent.
    const token = await auth.verifyIdToken(rawToken, true);
    if (!allowGuest && token.firebase.sign_in_provider === "anonymous") return 403;
    uid = token.uid;
  } catch (err) {
    if (isServerCredentialError(err)) {
      logServerError("authorize.verifyIdToken", err, { status: 503 });
      return 503;
    }
    // Token validation failure: expired, revoked, invalid signature, or wrong project audience
    const errCode = (err as { code?: string })?.code || "invalid_token";
    console.warn(`[AUTH] verifyIdToken rejected: ${errCode}`);
    return 401;
  }

  // Trust boundary enforcement: reject client spoofing if x-user-id conflicts with token UID
  const clientProvidedUid = request.headers.get("x-user-id");
  if (clientProvidedUid && clientProvidedUid !== uid) {
    return 403;
  }

  if (adminOnly) {
    try {
      const adminDoc = await serverDb().doc(`admins/${uid}`).get();
      if (!adminDoc.exists) return 403;
      const role = adminDoc.get("role");
      if (role !== "admin" && role !== "superadmin") return 403;
    } catch (err) {
      if (isServerCredentialError(err)) {
        logServerError("authorize.adminCheck", err, { status: 503 });
        return 503;
      }
      logServerError("authorize.adminCheck", err, { status: 503 });
      return 503;
    }
  }

  return uid;
}

export type CloudAccount = { cloud_name: string; api_key: string; api_secret: string };

export function environmentAccount(): CloudAccount {
  const { CLOUDINARY_CLOUD_NAME: cloud_name, CLOUDINARY_API_KEY: api_key, CLOUDINARY_API_SECRET: api_secret } = process.env;
  if (!cloud_name || !api_key || !api_secret) throw new Error("storage_unconfigured");
  return { cloud_name, api_key, api_secret };
}

import {
  isMockStorageEnabled,
  saveMockFile,
  detectImageExtensionAndMime,
  resolveRequestOrigin,
} from "./mockStorage";

export type UploadOptions = {
  request?: Request;
  reqOrigin?: string;
};

export async function sendImage(
  bytes: Buffer,
  folder: string,
  account: CloudAccount,
  options?: UploadOptions
): Promise<{ url: string; public_id: string }> {
  if (isMockStorageEnabled()) {
    const crypto = await import("node:crypto");
    const hash = crypto.createHash("sha256").update(bytes).digest("hex").slice(0, 16);
    const { ext } = detectImageExtensionAndMime(bytes);
    const cloudNameSafe = (account.cloud_name || "mock").replace(/[^a-zA-Z0-9_-]/g, "");
    const filename = `${cloudNameSafe}_mock_${hash}.${ext}`;

    await saveMockFile(bytes, folder, filename);

    const origin = options?.reqOrigin || resolveRequestOrigin(options?.request);
    const url = `${origin}/api/mock-storage/${folder}/${filename}`;
    const public_id = `${folder}/mock_${hash}`;
    return { url, public_id };
  }

  return new Promise<{ url: string; public_id: string }>((resolve, reject) => {
    cloudinary.uploader.upload_stream({
      ...account, folder, resource_type: "image", overwrite: false,
      allowed_formats: ["png", "jpg", "webp", "svg"],
    }, (error, result) => {
      if (error || !result?.secure_url?.startsWith("https://")) return reject(new Error("upload_failed"));
      resolve({ url: result.secure_url, public_id: result.public_id });
    }).end(bytes);
  });
}
