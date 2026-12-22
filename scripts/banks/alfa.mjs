// Альфа-Банк, two sources:
// 1. Sravni.ru (Sema, 2026-12-22) — automatic, every run: «Новые деньги», «Максимальный», «Альфа-Вклад». Public pages allowed by
//    robots.txt (no */api/*). Sravni gives the base rate for every client (no Alfa Only uplift), 500 000 ₽, terms 1/3/6/9/12.
// 2. manual/alfa.json — what Sravni does not have: А-Клуб, «Ключевой», Альфа-Счёт conditions; by hand from the bank's tariff PDF.
//    alfabank.ru itself is behind an anti-bot challenge — we do NOT work around it.
// Floating «Ключевой» is re-priced from the live key rate; the page flags the manual part once it is older than staleAfterDays.
import path from "node:path";
import { ROOT, readJSON, getText, sleep } from "../lib.mjs";

const BASE = "https://www.sravni.ru/bank/alfa-bank/vklady/";
const NOTE = "Базовая ставка для всех клиентов по данным Сравни.ру (сумма 500 тыс. ₽, с капитализацией). Для Alfa Only банк может дать чуть больше — точную ставку смотрите в приложении";
const PRODUCTS = {
  "alfa-vklad-novie-dengi": { name: "Альфа-Вклад Новые деньги", variant: "Новые деньги · базовая ставка", tier: "premium", minAmount: 50000 },
  "alfa-vklad-maksimalnyj": { name: "Альфа-Вклад Максимальный", variant: "Без пополнения · базовая ставка", tier: "both", minAmount: 50000 },
  "alfa-vklad-s-popolneniem-i-snyatiem": { name: "Альфа-Вклад", variant: "Без пополнения и снятия · базовая ставка", tier: "both", minAmount: 10000 },
};
const PERIOD = { oneMonth: 1, threeMonth: 3, sixMonth: 6, nineMonth: 9, oneYear: 12 };

/** One Sravni page → { alias: { months: rate } }; the terms come from the page's own query, not from its URL. */
export function parseSravni(html) {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("Сравни.ру: page data not found");
  const queries = JSON.parse(m[1]).props?.initialReduxState?.api?.queries || {};
  const key = Object.keys(queries).find(k => k.startsWith("deposits("));
  if (!key) throw new Error("Сравни.ру: deposits query not found");
  const q = JSON.parse(key.slice("deposits(".length, -1));
  if (q.currency !== "rub" || q.banks?.join() !== "alfa-bank") throw new Error("Сравни.ру: unexpected query");
  const months = q.periodCodes.map(c => PERIOD[c]);
  if (months.some(x => !x)) throw new Error(`Сравни.ру: unknown terms ${q.periodCodes}`);
  const out = {};
  for (const { product } of queries[key].data?.data || []) {
    const rates = product.details.filter(x => x.type === "rate");
    if (rates.length !== months.length) throw new Error(`Сравни.ру: ${product.alias}: ${rates.length} rates for ${months.length} terms`);
    out[product.alias] = Object.fromEntries(rates.map((x, i) => [months[i], x.value]).filter(([, v]) => v != null));
  }
  return out;
}

async function fetchSravni() {
  const grid = {};
  // 3/6/12 months · 9 months · 1 month (Sravni answers "2 months" with its 1-month bucket)
  for (const p of ["", "na-9-mesjacev/", "na-2-mesjaca/"]) {
    for (const [alias, rates] of Object.entries(parseSravni(await getText(BASE + p)))) grid[alias] = { ...grid[alias], ...rates };
    await sleep(1500);
  }
  return Object.entries(PRODUCTS).map(([alias, p]) => {
    const rates = grid[alias] || {};
    for (const t of [3, 6, 12]) if (rates[t] == null) throw new Error(`Сравни.ру: ${p.name}: no rate for ${t} months`);
    for (const v of Object.values(rates)) if (!(v >= 3 && v <= 25)) throw new Error(`Сравни.ру: ${p.name}: sanity check failed (${v}%)`);
    return { type: "deposit", ...p, tierName: "Все клиенты", rates, payout: "monthly", capitalization: "optional", topup: "нет", withdraw: "нет", note: NOTE, source: BASE };
  });
}

export async function fetchAlfa({ keyRate = null } = {}) {
  const m = readJSON(path.join(ROOT, "manual/alfa.json"));
  const age = Math.round((Date.now() - Date.parse(m.asOf)) / 864e5);
  const manual = m.products.map(p => {
    const q = { tier: m.tier, tierName: m.tierName, manual: true, asOf: m.asOf, ...p };
    if (p.floating && keyRate != null && m.keyRateAtEntry != null) {
      const d = keyRate - m.keyRateAtEntry;
      q.rates = Object.fromEntries(Object.entries(p.rates).map(([k, v]) => [k, Math.round((v + d) * 100) / 100]));
    }
    return q;
  });
  const products = [...await fetchSravni(), ...manual].map(p => ({ bank: "alfa", ...p }));
  const stale = age > (m.staleAfterDays ?? 14);
  const errors = [`А-Клуб, «Ключевой» и Альфа-Счёт — вручную по тарифам банка, сверено ${m.asOf.split("-").reverse().join(".")}${stale ? `, данным ${age} дн. — пора сверить` : ""}`];
  return { products, errors, manual: { asOf: m.asOf, age, stale } };
}
