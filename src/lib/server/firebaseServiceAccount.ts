export type ParsedServiceAccount = {
  projectId: string;
  clientEmail: string;
  privateKey: string;
};

export type ServiceAccountParseResult =
  | {
      ok: true;
      account: ParsedServiceAccount;
      format: "json" | "double_encoded_json" | "quoted_json" | "multiline_json" | "base64_json";
    }
  | { ok: false; reason: string };

function escapeLiteralNewlinesInJsonStrings(input: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        out += ch;
        inString = false;
        continue;
      }
      if (ch === "\n") {
        out += "\\n";
        continue;
      }
      if (ch === "\r") {
        continue;
      }
      out += ch;
      continue;
    }
    if (ch === '"') {
      inString = true;
    }
    out += ch;
  }
  return out;
}

function looksLikeFilePath(value: string): boolean {
  const unquoted = value.trim().replace(/^["']|["']$/g, "");
  return (
    /^[A-Za-z]:[\\/]/.test(unquoted) ||
    unquoted.startsWith("\\\\") ||
    (/^(\/|\.\.?\/)/.test(unquoted) && !unquoted.startsWith("{")) ||
    (/\.json$/i.test(unquoted) && !unquoted.includes("{"))
  );
}

function validateParsedServiceAccountObject(
  candidate: unknown,
): { ok: true; account: ParsedServiceAccount } | { ok: false; reason: string } {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    return { ok: false, reason: "json_not_object" };
  }
  const obj = candidate as Record<string, unknown>;
  const projectId = String(obj.project_id ?? obj.projectId ?? "").trim();
  const clientEmail = String(obj.client_email ?? obj.clientEmail ?? "").trim();
  const rawPrivateKey = String(obj.private_key ?? obj.privateKey ?? "");

  if (!projectId) {
    return { ok: false, reason: "missing_project_id" };
  }
  if (!clientEmail || !clientEmail.includes("@")) {
    return { ok: false, reason: "missing_client_email" };
  }
  if (!rawPrivateKey) {
    return { ok: false, reason: "missing_private_key" };
  }

  const privateKey = rawPrivateKey
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();

  if (!privateKey.includes("-----BEGIN") || !privateKey.includes("PRIVATE KEY-----")) {
    return { ok: false, reason: "invalid_private_key_format" };
  }

  return {
    ok: true,
    account: {
      projectId,
      clientEmail,
      privateKey: `${privateKey}\n`,
    },
  };
}

export function parseFirebaseServiceAccountJson(rawValue: string): ServiceAccountParseResult {
  const trimmed = String(rawValue || "").replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    return { ok: false, reason: "empty_value" };
  }
  if (looksLikeFilePath(trimmed)) {
    return { ok: false, reason: "path_provided_instead_of_json" };
  }

  const attempts: Array<{
    format: "json" | "double_encoded_json" | "quoted_json" | "multiline_json" | "base64_json";
    tryParse: () => unknown;
  }> = [
    {
      format: "json",
      tryParse: () => JSON.parse(trimmed),
    },
    {
      format: "double_encoded_json",
      tryParse: () => {
        const first = JSON.parse(trimmed);
        if (typeof first !== "string") throw new Error("not_double_encoded");
        return JSON.parse(first);
      },
    },
    {
      format: "quoted_json",
      tryParse: () => {
        if (
          (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
          (trimmed.startsWith('"') && trimmed.endsWith('"'))
        ) {
          const unwrapped = trimmed.slice(1, -1).trim();
          try {
            return JSON.parse(unwrapped);
          } catch {
            return JSON.parse(escapeLiteralNewlinesInJsonStrings(unwrapped));
          }
        }
        throw new Error("not_quoted");
      },
    },
    {
      format: "multiline_json",
      tryParse: () => {
        if (!trimmed.includes("\n") && !trimmed.includes("\r")) {
          throw new Error("no_multiline");
        }
        return JSON.parse(escapeLiteralNewlinesInJsonStrings(trimmed));
      },
    },
    {
      format: "base64_json",
      tryParse: () => {
        if (trimmed.startsWith("{") || trimmed.length < 64 || !/^[A-Za-z0-9+/=_\r\n-]+$/.test(trimmed)) {
          throw new Error("not_base64");
        }
        const decoded = Buffer.from(trimmed.replace(/\s+/g, ""), "base64").toString("utf8").trim();
        if (!decoded.startsWith("{")) {
          throw new Error("base64_not_json");
        }
        return JSON.parse(decoded);
      },
    },
  ];

  let sawJsonObject = false;
  let objectValidationFailure: string | null = null;

  for (const attempt of attempts) {
    try {
      const parsed = attempt.tryParse();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        sawJsonObject = true;
        const validated = validateParsedServiceAccountObject(parsed);
        if (validated.ok) {
          return { ok: true, account: validated.account, format: attempt.format };
        }
        objectValidationFailure = validated.reason;
      }
    } catch {
      // Try next safe parsing strategy
    }
  }

  if (sawJsonObject && objectValidationFailure) {
    return { ok: false, reason: objectValidationFailure };
  }
  return { ok: false, reason: "invalid_json" };
}
