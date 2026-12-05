export function sanitizeServerError(err: unknown): { code: string; reason: string } {
  const errObj = err as { code?: string | number; reason?: string } | null | undefined;
  const rawCode = errObj?.code;
  const code =
    typeof rawCode === "string" || typeof rawCode === "number"
      ? String(rawCode)
      : err instanceof Error && /^[a-z0-9_:-]{2,64}$/i.test(err.message)
        ? err.message
        : "internal_error";

  const rawMsg =
    typeof errObj?.reason === "string" && errObj.reason
      ? errObj.reason
      : err instanceof Error
        ? err.message
        : String(err ?? "unknown_error");

  const sanitized = rawMsg
    .replace(/-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g, "[REDACTED_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(/\b(AIza[0-9A-Za-z_-]{10,}|gh[pousr]_[0-9A-Za-z]{10,}|sk_[A-Za-z0-9_-]{10,})\b/g, "[REDACTED_TOKEN]")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]")
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]*)?/g, "[REDACTED_JWT]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);

  return { code, reason: sanitized || "unknown_error" };
}

export function logServerError(
  operation: string,
  err: unknown,
  context?: Record<string, string | number | boolean | null | undefined>,
): void {
  const { code, reason } = sanitizeServerError(err);
  const safeContext: Record<string, string | number | boolean | null> = {};
  if (context) {
    for (const [k, v] of Object.entries(context)) {
      if (v !== undefined) safeContext[k] = v;
    }
  }
  console.error("[SERVER_ERROR]", {
    operation,
    code,
    reason,
    ...(Object.keys(safeContext).length > 0 ? safeContext : {}),
  });
}
