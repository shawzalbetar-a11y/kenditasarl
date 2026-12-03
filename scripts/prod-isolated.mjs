import { spawn } from "node:child_process";
import path from "node:path";
import { ISOLATED_ENV, checkPort, waitForPort, seedEmulators } from "./dev-isolated.mjs";

const ROOT_DIR = "D:\\kenditasarl";
const FIREBASE_BIN = path.join(ROOT_DIR, "tests", "firestore", "node_modules", ".bin", "firebase.cmd");
const FIREBASE_JSON = path.join(ROOT_DIR, "firebase.json");

async function main() {
  console.log("=== STARTING PRODUCTION ENVIRONMENT IN ISOLATED MODE ===");

  // 1. Emulators
  let emuAuth = await checkPort(19099);
  let emuFirestore = await checkPort(18080);
  if (!emuAuth || !emuFirestore) {
    console.log("[PROD RUNNER] Starting Firebase Emulators...");
    const emuChild = spawn(FIREBASE_BIN, [
      "emulators:start",
      "--only", "auth,firestore",
      "--project", "demo-kenditasarla-rules",
      "--config", FIREBASE_JSON,
    ], {
      cwd: ROOT_DIR,
      env: ISOLATED_ENV,
      stdio: "pipe",
      shell: true,
    });
    emuChild.stdout.on("data", d => process.stdout.write("[EMU] " + d));
    emuChild.stderr.on("data", d => process.stderr.write("[EMU ERR] " + d));
    await waitForPort(18080, "127.0.0.1", 30000);
    await waitForPort(19099, "127.0.0.1", 30000);
    await new Promise(r => setTimeout(r, 1500));
  }
  await seedEmulators();

  // Also seed phase09a3 calibrated test products
  console.log("[PROD RUNNER] Seeding phase09a3 calibrated fixtures...");
  const tsxBin = path.join(ROOT_DIR, "tests", "firestore", "node_modules", ".bin", "tsx.cmd");
  await new Promise((resolve, reject) => {
    const seedProc = spawn(tsxBin, ["scripts/phase09a3-seed.mts"], {
      cwd: ROOT_DIR,
      env: ISOLATED_ENV,
      stdio: "inherit",
      shell: true
    });
    seedProc.on("exit", (code) => {
      if (code === 0) resolve(true);
      else reject(new Error(`phase09a3-seed exited with ${code}`));
    });
  });

  // 2. Production Store
  console.log("[PROD RUNNER] Starting Store in PRODUCTION mode on http://localhost:3000...");
  const storeBin = path.join(ROOT_DIR, "node_modules", ".bin", "next.cmd");
  const storeChild = spawn(storeBin, ["start", "-p", "3000", "-H", "0.0.0.0"], {
    cwd: ROOT_DIR,
    env: ISOLATED_ENV,
    stdio: "pipe",
    shell: true,
  });
  storeChild.stdout.on("data", d => process.stdout.write("[STORE PROD] " + d));
  storeChild.stderr.on("data", d => process.stderr.write("[STORE ERR] " + d));

  const storeReady = await waitForPort(3000, "127.0.0.1", 45000);
  if (!storeReady) {
    console.error("[ERROR] Failed to start production server on port 3000");
    process.exit(1);
  }
  console.log("🚀 PRODUCTION SERVER READY ON http://localhost:3000");

  const shutdown = () => {
    try { storeChild.kill(); } catch {}
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch(console.error);
