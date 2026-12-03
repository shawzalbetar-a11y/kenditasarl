export const recipientGenders = ["unknown", "male", "female"] as const;
export const recipientAges = ["unknown", "adult", "child", "baby"] as const;
export type Recipient = {
  gender?: (typeof recipientGenders)[number];
  ageGroup?: (typeof recipientAges)[number];
};
export type DemographicProduct = {
  category?: string;
  category_id?: string;
  gender?: string;
  age_group?: string;
  audience?: string;
};
export function roleDefaults(role: string): Recipient {
  const male = ["father", "grandfather", "son"].includes(role);
  const female = ["mother", "grandmother", "daughter"].includes(role);
  const ageGroup = ["son", "daughter", "child"].includes(role)
    ? "child"
    : role === "baby"
      ? "baby"
      : male || female
        ? "adult"
        : "unknown";
  return { gender: male ? "male" : female ? "female" : "unknown", ageGroup };
}
export function productDemographics(p: DemographicProduct) {
  const genderAlias: Record<string, string> = {
    men: "male",
    mens: "male",
    male: "male",
    women: "female",
    womens: "female",
    female: "female",
    unisex: "unisex",
  };
  const audience = String(p.audience || p.gender || "").toLowerCase();
  const legacyAge = ["men", "mens", "women", "womens"].includes(audience)
    ? "adult"
    : ["kids", "child", "children"].includes(audience)
      ? "child"
      : "unknown";
  return {
    gender:
      genderAlias[String(p.gender ?? audience).toLowerCase()] || "unknown",
    age_group:
      p.age_group === undefined
        ? legacyAge
        : ["adult", "child", "baby", "all"].includes(p.age_group)
          ? p.age_group
          : "unknown",
  };
}
export function recipientSizeEligible(p: DemographicProduct, member: Recipient & {roleId?:string}, size:string) {
  const category=String(p.category_id || p.category || "");
  if (!/shirt|hoodie|apparel|clothing/i.test(category)) return true;
  const age=member.ageGroup ?? roleDefaults(member.roleId || "").ageGroup;
  if (!age || age==="unknown") return true;
  const value=size.trim().toLowerCase();
  const sizeAge=/baby|bebek|رضيع|\d\s*(?:months?|mos?|ay|شهر|أشهر|m$)/i.test(value) ? "baby"
    : /kids?|child|junior|youth|çocuk|طفل|أطفال|\d\s*(?:years?|yrs?|yaş|سنوات|سنة|y$)/i.test(value) ? "child"
    : /adult|yetişkin|بالغ/i.test(value) ? "adult" : null;
  if (sizeAge) return sizeAge===age;
  return productDemographics(p).age_group !== "all" || age === "adult";
}
export const audienceKeys=["mens","womens","boys","girls","babies","unisex"] as const;
export function recipientAudience(m:Recipient & {roleId?:string}) {
 const {gender,ageGroup}={...roleDefaults(m.roleId||""),...m};
 if(ageGroup==="baby") return "babies";
 if(gender==="male") return ageGroup==="child"?"boys":"mens";
 if(gender==="female") return ageGroup==="child"?"girls":"womens";
 return "unisex";
}
export function visibleAudiences(p: DemographicProduct & {presentationAudiences?:string[]}) {
 if(p.presentationAudiences) return p.presentationAudiences;
 const d=productDemographics(p);
 return audienceKeys.filter(key=>{
  if(key==="unisex") return d.gender==="unisex";
  const age=key==="babies"?"baby":["boys","girls"].includes(key)?"child":"adult";
  return (d.age_group==="all"||d.age_group===age) && (key==="babies"||d.gender==="unisex"||d.gender===(["mens","boys"].includes(key)?"male":"female"));
 });
}
export function demographicIssue(p:DemographicProduct,m:Recipient & {roleId?:string}) {
 if(recipientEligible(p,m)) return "";
 const d=productDemographics(p), profile={...roleDefaults(m.roleId||""),...m};
 if((profile.ageGroup!=="unknown" && d.age_group==="unknown") || (profile.gender!=="unknown" && d.gender==="unknown")) return "unknownDemographics";
 return "ineligible";
}
export function recipientEligible(
  p: DemographicProduct,
  member: Recipient & { roleId?: string },
) {
  const m = { ...roleDefaults(member.roleId || ""), ...member };
  const category = String(p.category_id || p.category || "").toLowerCase();
  if (
    ["phone_cases", "phone_case", "mugs", "mug", "gifts", "gift"].includes(
      category,
    )
  )
    return true;
  const d = productDemographics(p);
  return (
    (!m.gender ||
      m.gender === "unknown" ||
      d.gender === "unisex" ||
      d.gender === m.gender) &&
    (!m.ageGroup ||
      m.ageGroup === "unknown" ||
      d.age_group === "all" ||
      d.age_group === m.ageGroup)
  );
}
