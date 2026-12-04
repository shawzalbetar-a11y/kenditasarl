import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {createRequire} from "node:module";

const deps = createRequire(new URL("../firestore/package.json", import.meta.url));
export async function verifyMultiAreaPackages(orderId: string, items: Record<string, any>[]) {
  const bundle = await deps("esbuild").build({
    stdin: {resolveDir: process.cwd(), contents: `
      import { buildPackage } from "./kenditasarl-admin/src/lib/production-job";
      import { verifyProductionZip } from "./kenditasarl-admin/src/lib/production-zip";
      window.verifyItem = async ({orderId, item}) => {
        const {zip, manifest} = await buildPackage(orderId, item);
        await verifyProductionZip(zip, manifest);
        return manifest;
      };`},
    bundle: true, platform: "browser", write: false, define: {"process.env": JSON.stringify({NODE_ENV: "test"})},
  });
  const browser = await deps("playwright-core").chromium.launch({channel: "chrome", headless: true});
  try {
    const page = await browser.newPage();
    await page.route("**/*", async (route: any) => {
      const url = new URL(route.request().url());
      if (url.origin !== "https://matching.test") return route.abort();
      if (url.pathname === "/") return route.fulfill({contentType: "text/html", body: "<html></html>"});
      if (/^\/production-fonts\/[\w-]+\.woff$/.test(url.pathname)) return route.fulfill({
        contentType: "font/woff", body: await fs.readFile(path.join("kenditasarl-admin/public", url.pathname.slice(1))),
      });
      return route.fulfill({status: 404, body: ""});
    });
    await page.goto("https://matching.test/");
    await page.addScriptTag({content: bundle.outputFiles[0].text});
    for (const item of items) {
      const manifest = await page.evaluate((arg: any) => (window as any).verifyItem(arg), {orderId, item});
      assert.equal(manifest.pieceId, item.bundle_item_id);
      assert.equal(manifest.memberId, item.bundle_member_id);
      assert.equal(manifest.quantity, item.quantity);
      assert.equal(manifest.files.length, item.product_family === "phone_case" ? 1 : item.selected_placement_ids.length);
      assert.deepEqual(new Set(manifest.files.flatMap((f: any) => f.placement.split("+"))), new Set(item.selected_placement_ids));
      assert.ok(manifest.files.every((f: any) => f.sha256.length === 64 && f.dpi > 0 && f.coordinates.frame));
      console.log("Verified archived PNGs:", item.bundle_item_id, manifest.files.map((f: any) => f.fileName).join(", "));
    }
  } finally { await browser.close(); }
}
