// Shared derivations for data.json, used by update.mjs (stored as data.highlights)
// and by notify.mjs (Telegram digest), so the page and the message always show the same picks.
export const isNewMoney = p => /нов(ые|ых) деньг/i.test(p.variant || "");
export const realistic = s => s.guaranteed ?? s.rate;

export function bestDeposit(products, terms, filter = () => true, exclude = new Set()) {
  let best = null;
  for (const p of products.filter(p => p.type === "deposit" && filter(p))) {
    if (exclude.has(p.id)) continue;
    for (const m of terms) {
      const r = p.rates?.[m];
      if (r == null) continue;
      if (!best || r > best.rate + 1e-9 || (Math.abs(r - best.rate) < 1e-9 && m < best.term)) best = { id: p.id, term: m, rate: r };
    }
  }
  return best;
}
// on equal rates prefer the account more clients can open (not Private-only)
export const bestSavings = products => products.filter(p => p.type === "savings").sort((a, b) => realistic(b) - realistic(a) || (a.tier === "private") - (b.tier === "private"))[0];

/** 3 deposit picks + best no-conditions savings account. */
export function highlights(data) {
  const P = data.products, used = new Set(), out = [];
  const add = (title, why, b) => { if (!b) return; used.add(b.id); out.push({ kind: "deposit", title, why, ...b }); };
  add("Короткий срок · 2–3 мес", "Самая высокая ставка, если деньги понадобятся через 2–3 месяца.", bestDeposit(P, [2, 3]));
  add("Оптимум · 4–6 мес", "Фиксирует ставку на полгода — полезно, если ключевую начнут снижать.", bestDeposit(P, [4, 5, 6], () => true, used));
  add("Без «новых денег»", "Можно открыть на деньги, которые уже лежат в этом банке.", bestDeposit(P, [3, 4, 5, 6], p => !isNewMoney(p) && !p.floating, used));
  const s = bestSavings(P);
  if (s) out.push({ kind: "savings", title: "Накопительный без условий", why: "Деньги доступны в любой день, без трат по карте и промо-периодов.", id: s.id, term: null, rate: realistic(s) });
  return out;
}
