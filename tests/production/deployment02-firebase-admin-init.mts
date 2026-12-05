import assert from "node:assert/strict";
import fs from "node:fs";
import { deleteApp, getApps } from "firebase-admin/app";
import {
  FirebaseAdminConfigError,
  parseFirebaseServiceAccountJson,
  resolveFirebaseAdminConfig,
  sanitizeServerError,
  serverDb,
} from "../../src/lib/server/cloudinaryServer";
import { GET as getMatchingCollections } from "../../src/app/api/matching-collections/route";
import { GET as getPhoneCatalog } from "../../src/app/api/phone-catalog/route";

const SAMPLE_SA = {
  type: "service_account",
  project_id: "kenditasarla-prod",
  private_key_id: "key-123",
  private_key: "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCtest\n-----END PRIVATE KEY-----\n",
  client_email: "firebase-adminsdk@kenditasarla-prod.iam.gserviceaccount.com",
};

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed += 1;
  console.log(`PASS [${passed}]: ${name}`);
}

async function run() {
  await test("parses standard single-line FIREBASE_SERVICE_ACCOUNT_KEY JSON", () => {
    const res = parseFirebaseServiceAccountJson(JSON.stringify(SAMPLE_SA));
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.format, "json");
    assert.equal(res.account.projectId, "kenditasarla-prod");
    assert.equal(res.account.clientEmail, SAMPLE_SA.client_email);
    assert.ok(res.account.privateKey.includes("\n"));
  });

  await test("parses double-encoded JSON string in FIREBASE_SERVICE_ACCOUNT_KEY", () => {
    const res = parseFirebaseServiceAccountJson(JSON.stringify(JSON.stringify(SAMPLE_SA)));
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.format, "double_encoded_json");
    assert.equal(res.account.projectId, "kenditasarla-prod");
  });

  await test("parses single-quoted JSON in FIREBASE_SERVICE_ACCOUNT_KEY", () => {
    const res = parseFirebaseServiceAccountJson(`'${JSON.stringify(SAMPLE_SA)}'`);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.format, "quoted_json");
    assert.equal(res.account.projectId, "kenditasarla-prod");
  });

  await test("parses multi-line JSON with raw unescaped newlines inside private_key", () => {
    const brokenMultiline = `{\n  "type": "service_account",\n  "project_id": "kenditasarla-prod",\n  "client_email": "${SAMPLE_SA.client_email}",\n  "private_key": "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCtest\n-----END PRIVATE KEY-----\n"\n}`;
    const res = parseFirebaseServiceAccountJson(brokenMultiline);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.format, "multiline_json");
    assert.ok(res.account.privateKey.includes("-----BEGIN PRIVATE KEY-----\n"));
  });

  await test("normalizes double-escaped \\\\n inside private_key", () => {
    const doubleEscaped = { ...SAMPLE_SA, private_key: SAMPLE_SA.private_key.replace(/\n/g, "\\n") };
    const res = parseFirebaseServiceAccountJson(JSON.stringify(doubleEscaped));
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.ok(res.account.privateKey.includes("\n"));
    assert.ok(!res.account.privateKey.includes("\\n"));
  });

  await test("parses base64-encoded service account JSON", () => {
    const b64 = Buffer.from(JSON.stringify(SAMPLE_SA), "utf8").toString("base64");
    const res = parseFirebaseServiceAccountJson(b64);
    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.format, "base64_json");
    assert.equal(res.account.projectId, "kenditasarla-prod");
  });

  await test("rejects Windows path provided in FIREBASE_SERVICE_ACCOUNT_KEY", () => {
    const res = parseFirebaseServiceAccountJson("D:/kenditasarl-secrets/firebase-admin.json");
    assert.equal(res.ok, false);
    if (res.ok) return;
    assert.equal(res.reason, "path_provided_instead_of_json");
  });

  await test("Vercel runtime prioritizes FIREBASE_SERVICE_ACCOUNT_KEY even if Windows GAC is set", () => {
    const cfg = resolveFirebaseAdminConfig(
      {
        NODE_ENV: "production",
        VERCEL: "1",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "kenditasarla-prod",
        FIREBASE_SERVICE_ACCOUNT_KEY: JSON.stringify(SAMPLE_SA),
        GOOGLE_APPLICATION_CREDENTIALS: "D:/kenditasarl-secrets/firebase-admin.json",
      },
      { platform: "linux" },
    );
    assert.equal(cfg.mode, "service_account");
    if (cfg.mode !== "service_account") return;
    assert.equal(cfg.source, "FIREBASE_SERVICE_ACCOUNT_KEY");
    assert.equal(cfg.projectId, "kenditasarla-prod");
  });

  await test("Vercel runtime rejects Windows GOOGLE_APPLICATION_CREDENTIALS when inline key absent", () => {
    assert.throws(
      () =>
        resolveFirebaseAdminConfig(
          {
            NODE_ENV: "production",
            VERCEL: "1",
            NEXT_PUBLIC_FIREBASE_PROJECT_ID: "kenditasarla-prod",
            GOOGLE_APPLICATION_CREDENTIALS: "D:/kenditasarl-secrets/firebase-admin.json",
          },
          { platform: "linux" },
        ),
      (err: unknown) => err instanceof FirebaseAdminConfigError && err.code === "firebase_windows_path_unsupported",
    );
  });

  await test("Vercel runtime fails fast when FIREBASE_SERVICE_ACCOUNT_KEY is missing", () => {
    assert.throws(
      () =>
        resolveFirebaseAdminConfig(
          {
            NODE_ENV: "production",
            VERCEL: "1",
            NEXT_PUBLIC_FIREBASE_PROJECT_ID: "kenditasarla-prod",
          },
          { platform: "linux" },
        ),
      (err: unknown) => err instanceof FirebaseAdminConfigError && err.code === "firebase_admin_credential_missing",
    );
  });

  await test("detects project_id mismatch between NEXT_PUBLIC_FIREBASE_PROJECT_ID and service account", () => {
    assert.throws(
      () =>
        resolveFirebaseAdminConfig(
          {
            NODE_ENV: "production",
            VERCEL: "1",
            NEXT_PUBLIC_FIREBASE_PROJECT_ID: "different-project",
            FIREBASE_SERVICE_ACCOUNT_KEY: JSON.stringify(SAMPLE_SA),
          },
          { platform: "linux" },
        ),
      (err: unknown) => err instanceof FirebaseAdminConfigError && err.code === "firebase_project_id_mismatch",
    );
  });

  await test("Localhost Windows resolves GOOGLE_APPLICATION_CREDENTIALS file cleanly", () => {
    const cfg = resolveFirebaseAdminConfig(
      {
        NODE_ENV: "development",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "kenditasarla-prod",
        GOOGLE_APPLICATION_CREDENTIALS: "D:/kenditasarl-secrets/firebase-admin.json",
      },
      {
        platform: "win32",
        fileExists: (p) => p === "D:/kenditasarl-secrets/firebase-admin.json",
        readFile: () => JSON.stringify(SAMPLE_SA),
      },
    );
    assert.equal(cfg.mode, "service_account");
    if (cfg.mode !== "service_account") return;
    assert.equal(cfg.source, "GOOGLE_APPLICATION_CREDENTIALS");
    assert.equal(cfg.projectId, "kenditasarla-prod");
  });

  await test("sanitizeServerError strips private keys, tokens, JWTs, and emails", () => {
    const dirty = new Error(
      "Failed for admin@example.com with Bearer secretToken123 and AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz and -----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----",
    );
    const clean = sanitizeServerError(dirty);
    assert.ok(!clean.reason.includes("admin@example.com"));
    assert.ok(!clean.reason.includes("secretToken123"));
    assert.ok(!clean.reason.includes("AIzaSy"));
    assert.ok(!clean.reason.includes("BEGIN PRIVATE KEY"));
  });

  // Live integration test against real Firebase if .env.local exists
  if (fs.existsSync(".env.local")) {
    const envText = fs.readFileSync(".env.local", "utf8");
    const envMap: Record<string, string> = {};
    for (const line of envText.split(/\r?\n/)) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
      if (m) envMap[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
    }
    const gacPath = envMap.GOOGLE_APPLICATION_CREDENTIALS;
    if (gacPath && fs.existsSync(gacPath)) {
      const realSaJson = fs.readFileSync(gacPath, "utf8");
      const pubProjectId = envMap.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

      // 1) Localhost mode via GOOGLE_APPLICATION_CREDENTIALS
      await test("Real Firebase (Localhost GOOGLE_APPLICATION_CREDENTIALS): app reuse & API 200", async () => {
        for (const a of getApps()) await deleteApp(a);
        delete process.env.VERCEL;
        delete process.env.VERCEL_ENV;
        delete process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = pubProjectId;
        process.env.GOOGLE_APPLICATION_CREDENTIALS = gacPath;

        const db1 = serverDb();
        const db2 = serverDb();
        assert.equal(db1, db2);
        assert.equal(getApps().filter((a) => a.name === "cloudinary-server").length, 1);

        const r1 = await getMatchingCollections(new Request("http://localhost:3000/api/matching-collections"));
        assert.equal(r1.status, 200);
        const body1 = await r1.json();
        assert.ok(Array.isArray(body1.templates) && body1.templates.length > 0);
      });

      // 2) Simulated Vercel mode via FIREBASE_SERVICE_ACCOUNT_KEY (NO GOOGLE_APPLICATION_CREDENTIALS)
      await test("Real Firebase (Simulated Vercel FIREBASE_SERVICE_ACCOUNT_KEY): API 200 across routes", async () => {
        for (const a of getApps()) await deleteApp(a);
        process.env.VERCEL = "1";
        delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = pubProjectId;
        process.env.FIREBASE_SERVICE_ACCOUNT_KEY = realSaJson;

        const r1 = await getMatchingCollections(new Request("https://kenditasarl.vercel.app/api/matching-collections"));
        assert.equal(r1.status, 200);
        const body1 = await r1.json();
        assert.ok(Array.isArray(body1.templates) && body1.templates.length > 0);

        const r2 = await getMatchingCollections(new Request("https://kenditasarl.vercel.app/api/matching-collections?catalog=1"));
        assert.equal(r2.status, 200);
        const body2 = await r2.json();
        assert.ok(Array.isArray(body2.products) && body2.products.length > 0);

        const r3 = await getPhoneCatalog();
        assert.equal(r3.status, 200);
        const body3 = await r3.json();
        assert.ok(Array.isArray(body3.brands) && body3.brands.length > 0);

        delete process.env.VERCEL;
        delete process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
        for (const a of getApps()) await deleteApp(a);
      });
    }
  }

  console.log(`ALL_DEPLOYMENT02_TESTS_PASSED=${passed}`);
}

run().catch((err) => {
  console.error("TEST_FAILED:", err);
  process.exit(1);
});
