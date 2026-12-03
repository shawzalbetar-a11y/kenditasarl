import { getMockFile, isMockStorageEnabled } from "@/lib/server/mockStorage";

export const dynamic = "force-dynamic";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-user-id",
  "Cross-Origin-Resource-Policy": "cross-origin",
};

export async function OPTIONS() {
  if (!isMockStorageEnabled()) {
    return new Response(null, { status: 404 });
  }
  return new Response(null, {
    status: 204,
    headers: corsHeaders,
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> | { path: string[] } }
) {
  console.log('[MOCK STORAGE GET CALLED]', _request.url);
  if (!isMockStorageEnabled()) {
    console.log('[MOCK STORAGE] Not enabled!');
    return new Response("Not Found", { status: 404 });
  }

  const { path: segments } = await context.params;
  if (!segments || segments.length === 0) {
    return new Response("Not Found", { status: 404, headers: corsHeaders });
  }

  const filename = segments[segments.length - 1];
  const folder = segments.slice(0, segments.length - 1).join("/");

  const result = await getMockFile(folder, filename);
  if (!result) {
    return new Response("File Not Found", { status: 404, headers: corsHeaders });
  }

  return new Response(new Uint8Array(result.buffer), {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": result.mime,
      "Content-Length": result.buffer.length.toString(),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

export async function HEAD(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  if (!isMockStorageEnabled()) {
    return new Response(null, { status: 404 });
  }

  const { path: segments } = await context.params;
  if (!segments || segments.length === 0) {
    return new Response(null, { status: 404, headers: corsHeaders });
  }

  const filename = segments[segments.length - 1];
  const folder = segments.slice(0, segments.length - 1).join("/");

  const result = await getMockFile(folder, filename);
  if (!result) {
    return new Response(null, { status: 404, headers: corsHeaders });
  }

  return new Response(null, {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": result.mime,
      "Content-Length": result.buffer.length.toString(),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
