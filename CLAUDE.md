# Deposits & Savings Dashboard (RU, premium + Private Banking tiers)

Apple-style static dashboard of deposit (≤ 12 months, focus 2–6) and savings-account rates for premium **and Private Banking** clients of Сбер, ВТБ, Т-Банк, Альфа, Газпромбанк and ПСБ, plus the money-market funds. **No personal positions**: Sema had them removed on 2026-12-02 — don't add them back. Same design system as `~/ru-portfolio-dashboard`. Russian UI. Static `index.html` + `data.json`, no build step.

## Live / paths

| | |
|---|---|
| Live | https://lopushokbot.github.io/ru-deposits-dashboard/ (GitHub Pages, `main`, root) |
| GitHub | https://github.com/lopushokbot/ru-deposits-dashboard (**public**, by Sema's choice 2026-11-26; no personal data since positions were removed 2026-12-02 — older commits still contain the position names/rates) |
| Local | `/Users/iibot/ru-deposits-dashboard/` (outside ~/Documents — TCC blocks launchd there) |
| Schedule | **Weekly, Thursday 08:30 Dubai** (Sema, 2026-11-26). LaunchAgent `com.lopushokbot.ru-deposits` → `run.sh`; hourly ticks ask `scripts/schedule.mjs` what is due (catch-up if the Mac slept; failed Telegram send retried alone) |
| Telegram | Digest to Sema's DM after each weekly update: shared bot token `~/.claude/channels/telegram/.env`, chat id in local `.env` (`TELEGRAM_CHAT_ID`, chmod 600, gitignored — repo is public) |

## Files

```
index.html            page (CSS + JS); everything derived from data.json (highlights, best cells, tier filter «Все уровни / Премиум / Private»)
data.json             written by scripts/update.mjs; notes[] is the only hand-edited part
config.json           banks (tiers label, optional privateNote), funds, refAmount (3 mln ₽), terms
manual/alfa.json      Альфа rates incl. А-Клуб, maintained BY HAND (see below); each product has its own tier
scripts/lib.mjs       HTTP with system roots + Russian Trusted Root CA, MOEX ISS (funds, RUSFAR), cbr.ru key rate
scripts/banks/*.mjs   one module per bank → normalised products
scripts/derive.mjs    highlights (stored in data.json; page and Telegram use the same picks)
scripts/tiers.mjs     tier model + mergeTiers(): identical premium/Private rows collapse into one tier "both" row
scripts/notify.mjs    Telegram digest (`--dry` prints it)
scripts/schedule.mjs  weekly due-check; state in logs/state.json
scripts/pdf_ocr.swift Apple Vision OCR for the Sber leaflet (compiled to bin/pdf_ocr by run.sh; bin/ gitignored)
raw/                  Sber leaflet + OCR cache, PSB Private PDFs (gitignored)
```

## Sources (researched 2026-11-26)

| Bank | Tiers on page | Source |
|---|---|---|
| Сбер | СберПервый (levels 4–5 of «Премиальное обслуживание») · Sber Private Banking (level 6) | Premium leaflet PDF `SB_VIP_Leaflet_vkladi.pdf` on static storage; text is rasterised → OCR, re-run when sha256 or `PARSER` changes. Level bonuses read from the leaflet text: СберВклад Премиум +1,1 (+0,5 savings balance) vs +1,7; Управляй +0,2 vs +0,3; rest identical. HTML/API are behind an F5 JS challenge. |
| ВТБ | Привилегия (+ level «Изумруд») · Private Banking (segment ВИП = package «Прайм +») | Tariff book XLSX `t_vklady.xlsx` (zero-dep unzip/parse). Private: own new-money bonus; savings cap 30 mln, purchase bonus up to +4,5, level «Private Banking» +1,5. «Ключевой Привилегия» is Привилегия-only. Chrome UA required. Level names changed on 01.12.2026 (keys matched by regex). |
| Т-Банк | Premium · Private | Public JSON `api/common/v1/actual_deposit_rates` + `sa_products_info`. Deposit tier bonus is 0 today → one "both" row; split automatically if grids differ. |
| Альфа | Alfa Only · А-Клуб (Alfa's private banking) | **Manual**: alfabank.ru is behind ServicePipe anti-bot and robots.txt disallows `/api/*`. Do NOT bypass. Update `manual/alfa.json` from the tariff PDF on alfabank.servicecdn.ru (`deposits_alfa_<date>.pdf`, rasterised → OCR with `bin/pdf_ocr <pdf> all 3`; А-Клуб pages ~28–34); page flags it after 14 days. Floating «Ключевой» auto-shifts with the key rate. |
| ГПБ | Премиум (+3 п.п. «В Плюсе»); Private: no public grid | JSON backend `/rest/page/.../deposits/detail/?id=&cityId=617`, `/api/v1/gazprombank/content/?url=`; ids re-read from listing. `/private/deposits/` only says «до 13,90%» — shown as a note (`privateNote` in config). |
| ПСБ | Public rates (= Orange Premium Club, also open to Private) · Private Banking | `serverApp-state` JSON in product pages (base64 keys → `tableData`). Browser UA required. Private: PDFs linked from `/private/banking-products` (`privatebank_savings_terms.pdf`: Классический, Ежемесячный доход, Проценты вперёд, Опциональный; `savings_account_terms_capital_*.pdf`: «ПСБ Капитал»), read with Homebrew `pdftotext`. Skipped: «Семейный капитал» (one office only, lower rates), closed PROMO. |
| Funds | SBMM, AKMM, TMON, LQDT | MOEX ISS history, annualised simple return 7/30/90 d. |

iss.moex.com switched to the Russian state CA around 2026-11-24 — the CA bundle in `certs/` is used for every request.

## Rules

- A failing bank keeps its previous products (`stale`) and shows an error; < 3 fresh banks → no publish.
- Sanity checks throw rather than publish implausible numbers (OCR, XLSX layout).
- Don't hardcode rates in index.html.
- Every product has `tier` ∈ premium / private / both and a `tierName`. Highlights consider all tiers; on equal savings rates the non-Private account wins. If product ids change for a non-market reason (tier relabel), run once with `RESET_SEEN=1` so rows aren't badged «новинка», and drop artefact `changes`.
- Update RUNBOOK.md log after changes.
