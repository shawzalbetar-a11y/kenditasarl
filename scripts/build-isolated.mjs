import { spawn } from "node:child_process";
import path from "node:path";
import { ISOLATED_ENV } from "./dev-isolated.mjs";

const ROOT_DIR = "D:\\kenditasarl";
const nextBin = path.join(ROOT_DIR, "node_modules", ".bin", "next.cmd");

const child = spawn(nextBin, ["build"], {
  cwd: ROOT_DIR,
  env: { ...process.env, ...ISOLATED_ENV },
  stdio: "inherit",
  shell: true
});

child.on("exit", (code) => {
  process.exit(code || 0);
});
