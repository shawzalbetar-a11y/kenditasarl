import profiles from "./matching-cairo-fonts.json";

type Profile = (typeof profiles)[number];
const loaded = new Map<string, Promise<void>>();

// Some subset files share punctuation. Assign each code point to the first matching
// profile, so registration timing cannot change glyph selection between print runs.
function unicodeRange(profile: Profile) {
  const earlier = profiles
    .slice(0, profiles.indexOf(profile))
    .filter((p) => p.family === profile.family && p.weight === profile.weight);
  const visible: number[][] = [];
  for (const [a, b] of profile.ranges) {
    for (let code = a; code <= b; code++) {
      if (
        earlier.some((p) =>
          p.ranges.some(([lo, hi]) => lo <= code && code <= hi),
        )
      )
        continue;
      const tail = visible[visible.length - 1];
      if (tail && tail[1] + 1 === code) tail[1] = code;
      else visible.push([code, code]);
    }
  }
  return visible
    .map(([a, b]) => "U+" + a.toString(16) + "-" + b.toString(16))
    .join(",");
}

async function install(profile: Profile) {
  let promise = loaded.get(profile.file);
  if (!promise) {
    promise = (async () => {
      const response = await fetch("/production-fonts/" + profile.file);
      if (!response.ok) throw Error("FONT");
      const bytes = await response.arrayBuffer();
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      if (
        Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") !==
        profile.sha256
      )
        throw Error("FONT");
      const face = new FontFace("KT Print " + profile.family, bytes, {
        weight: String(profile.weight),
        unicodeRange: unicodeRange(profile),
      });
      document.fonts.add(await face.load());
    })().catch(() => {
      loaded.delete(profile.file);
      throw Error("FONT");
    });
    loaded.set(profile.file, promise);
  }
  await promise;
}

// Keep editable JSON in the original family. Only the transient read-only view
// uses the same pinned family and Unicode subset order as the Admin renderer.
export async function pinnedMatchingLayers(layers: Record<string, any>[]) {
  return Promise.all(
    layers.map(async (layer) => {
      if (
        layer.fontFamily !== "Cairo" ||
        (layer.fontStyle && layer.fontStyle !== "normal") ||
        Object.keys(layer.styles || {}).length ||
        typeof layer.text !== "string"
      )
        return layer;
      const weight = Number(
        ({ normal: 400, bold: 700 } as Record<string, number>)[
          layer.fontWeight
        ] ??
          layer.fontWeight ??
          400,
      );
      const candidates = profiles.filter((p) => p.weight === weight);
      const needed = new Set<Profile>();
      for (const ch of Array.from(layer.text as string)) {
        if (ch === "\n" || ch === "\r") continue;
        const code = ch.codePointAt(0)!;
        const subset = candidates.find((p) =>
          p.ranges.some(([a, b]) => a <= code && code <= b),
        );
        if (!subset) return layer;
        needed.add(subset);
      }
      await Promise.all(Array.from(needed, install));
      return { ...layer, fontFamily: "KT Print Cairo" };
    }),
  );
}
