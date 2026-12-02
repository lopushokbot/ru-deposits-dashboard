// Service tiers. Every product carries tier ∈ {"premium", "private", "both"} plus a bank-specific tierName.
// "both" = identical terms for the bank's premium and Private Banking clients (one row instead of two).
export const TIERS = ["premium", "private", "both"];

const sameTerms = (a, b) =>
  JSON.stringify(a.rates ?? null) === JSON.stringify(b.rates ?? null) &&
  (a.rate ?? null) === (b.rate ?? null) && (a.guaranteed ?? null) === (b.guaranteed ?? null) &&
  (a.conditions ?? null) === (b.conditions ?? null);

/**
 * Merge a bank's premium-tier and Private-tier product lists: products with the same type/name/variant and
 * identical rates collapse into one "both" row; the rest stay separate.
 * names = { premium: "СберПервый", private: "Sber Private Banking", both: "СберПервый · Private" }
 */
export function mergeTiers(premium, priv, names) {
  const key = p => `${p.type}|${p.name}|${p.variant ?? ""}`;
  const rest = new Map(priv.map(p => [key(p), p]));
  const out = [];
  for (const a of premium) {
    const b = rest.get(key(a));
    if (b && sameTerms(a, b)) { out.push({ ...a, tier: "both", tierName: names.both }); rest.delete(key(a)); }
    else out.push({ ...a, tier: "premium", tierName: names.premium });
  }
  for (const b of rest.values()) out.push({ ...b, tier: "private", tierName: names.private });
  return out;
}
