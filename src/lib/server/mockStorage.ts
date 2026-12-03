import fs from "node:fs";
import path from "node:path";

/**
 * Checks if mock storage is enabled.
 * Strictly forbidden in production (NODE_ENV === "production").
 */
export function isMockStorageEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    (process.env.MOCK_CLOUDINARY === "1" || process.env.MOCK_STORAGE === "1")
  );
}

/**
 * Resolves the absolute directory for mock storage files.
 * Uses .mock_storage in the project root.
 */
export function getMockStorageRoot(): string {
  const cwd = process.cwd();
  // Support running from root or from kenditasarl-admin subdirectory
  if (path.basename(cwd) === "kenditasarl-admin") {
    return path.resolve(cwd, "..", ".mock_storage");
  }
  return path.resolve(cwd, ".mock_storage");
}

/**
 * Detects image extension and MIME type from magic bytes.
 */
export function detectImageExtensionAndMime(bytes: Buffer): { ext: string; mime: string } {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) {
    return { ext: "png", mime: "image/png" };
  }
  if (bytes.length >= 3 && bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { ext: "webp", mime: "image/webp" };
  }
  // Check for SVG
  const snippet = bytes.toString("utf8", 0, Math.min(bytes.length, 256)).toLowerCase();
  if (snippet.includes("<svg") || snippet.includes("<?xml")) {
    return { ext: "svg", mime: "image/svg+xml" };
  }

  return { ext: "png", mime: "image/png" };
}

/**
 * Saves mock file bytes to isolated storage on disk.
 */
export async function saveMockFile(
  bytes: Buffer,
  folder: string,
  filename: string
): Promise<string> {
  const root = getMockStorageRoot();
  const safeFolder = folder.replace(/[^a-zA-Z0-9_\-\/]/g, "");
  const safeFilename = filename.replace(/[^a-zA-Z0-9_\-\.]/g, "");
  const targetDir = path.join(root, safeFolder);
  
  await fs.promises.mkdir(targetDir, { recursive: true });
  const targetPath = path.join(targetDir, safeFilename);
  await fs.promises.writeFile(targetPath, bytes);
  return targetPath;
}

/**
 * Reads a mock file from disk.
 * Returns null if file not found or if path traversal is detected.
 */
export async function getMockFile(
  folder: string,
  filename: string
): Promise<{ buffer: Buffer; mime: string } | null> {
  if (!isMockStorageEnabled()) return null;

  const root = getMockStorageRoot();
  // Prevent directory traversal
  const safeFolder = path.normalize(folder).replace(/^(\.\.[\/\\])+/, "");
  const safeFilename = path.basename(filename);
  
  const targetPath = path.resolve(root, safeFolder, safeFilename);
  if (!targetPath.startsWith(root)) {
    return null;
  }

  try {
    const buffer = await fs.promises.readFile(targetPath);
    const { mime } = detectImageExtensionAndMime(buffer);
    return { buffer, mime };
  } catch {
    return null;
  }
}

/**
 * Resolves the request origin cleanly, supporting localhost, 127.0.0.1, or local LAN IP.
 */
export function resolveRequestOrigin(request?: Request): string {
  if (!request) return "http://localhost:3000";

  // Check Origin header first
  const origin = request.headers.get("origin");
  if (origin && /^https?:\/\//i.test(origin)) {
    return origin.replace(/\/+$/, "");
  }

  // Derive from host / x-forwarded headers
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || url.host;
  const proto = request.headers.get("x-forwarded-proto") || (
    host.includes("localhost") || host.includes("127.0.0.1") || host.startsWith("192.168.") || host.startsWith("10.")
      ? "http"
      : url.protocol.replace(":", "")
  );

  return `${proto}://${host}`.replace(/\/+$/, "");
}
