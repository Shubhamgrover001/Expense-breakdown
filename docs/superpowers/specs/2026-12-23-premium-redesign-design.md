# Premium redesign

**Why:** make the tracker feel premium and uncluttered, and add widely used features, without losing saved data.

**Approach (approved 2026-12-23):** keep it a no-build, offline, plain-JavaScript PWA. Split pure data logic (`core.js`) from the interface (`app.js`). A framework rewrite was rejected: it adds a build step for no user benefit. Restyling the old single page was rejected: the new features would crowd it.

**Look:** white and deep emerald with sparing brass; dark mode is deep green. Tabs: Home, Insights, Plan, More, plus an Add button. One filled hero panel; everything else is quiet.

**Features**
1. Payment method (UPI, cash, card) on expenses, with totals.
2. Upcoming bills from recurring expenses, one tap to mark paid. In-app only.
3. Savings goals with target, date and monthly amount needed. Savings do not count as spending.
4. Udhaar and equal splits. A split logs only your share as spending; the rest is owed to you.
5. Insights: same-period comparison with last month, biggest increases, month-end forecast.
6. Search across all months by item, category, payment method and amount.

**Fixes:** whole-word category matching, decimal amounts, validated backup restore.

**Data:** same storage key, additive fields only. The pre-upgrade data is copied to a separate key once.

**Not included:** bank/SMS/UPI import, phone notifications, accounts or cloud sync.

**Build order:** core logic and tests, then layout, then feature screens, then upgrade and screen checks.

## Scan bill (approved 2026-12-23)
Pick a screenshot, photo or PDF, or take a photo. `scan.js` reads it on the device with Tesseract.js (images) and PDF.js (PDF text); `bill.js` finds the amount, date, name, category and payment method. The user always checks the form before anything is saved. The bill image is not stored. Libraries are in `vendor/` (Tesseract.js 7.0.0, core 7.0.0, English data 1.0.0, PDF.js 6.5.438), load on first use and are then cached for offline use. English only.
