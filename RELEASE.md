# Release pack: Overdue-Invoice Chaser (free page)

Audited and rebuilt on 2026-12-03 (Claude). `npm test`: 11 pass at that audit; the suite is 13 tests after the price and node-count check. `npm run build` is repeatable and the checked-in `public/index.html` matches it.

## What ships

- **Free page:** `public/index.html`, served as static assets by `wrangler.jsonc`. It funnels to the `$10` n8n Automation Pack (13 working nodes) on Payhip (`PAYHIP_URL`, default `https://payhip.com/b/tWJUD`). Counted from `Shoomaii/n8n-templates` `overdue-invoice-chaser/workflow.json`: 19 nodes in the file, 13 working nodes, 6 sticky notes.
- **Offline HTML (`release/overdue-invoice-chaser-pro.html`):** built locally, git-ignored. Same features as the free page without the Payhip and setup offers, for bundles. It is not a separate paid upgrade on its own.
- **Done-with-you setup offer ($129):** hidden unless the build sets `SERVICE_URL` or `CONTACT_EMAIL`. No personal address is baked into the public page any more.

## Page copy (for the deploy and any directory listing)

- **Title:** Overdue-Invoice Chaser: Free AR Aging & Payment Reminder Drafts
- **Description (≤160):** Paste an invoice CSV to see what's overdue by age, draft polite-to-firm payment reminders, and export an updated tracker. Runs in your browser, no account.

## Steps that need the owner

1. Deploy the free page: connect `Shoomaii/overdue-invoice-chaser` in Cloudflare (Workers & Pages, import repository) or run `npx wrangler deploy`. No Cloudflare build is connected to this repo today.
2. Open the Payhip link from the page and confirm it opens the n8n Automation Pack. The pack itself lives outside this repo and was not audited here.
3. Optional: rebuild with `CONTACT_EMAIL=you@example.com npm run build` to show the $129 setup offer, then commit `public/index.html`.

## Behaviour changes in this release

- Reminders are signed only with the name and company you type; no sample identity or late-fee wording is pre-filled.
- Nothing is stamped as reminded until you copy or open its email (or tick it).
- Rows with more values than headers (an unquoted comma) are skipped and block the tracker export, so a reminder can never quote a shifted amount.
- Day/month date order is detected per file; mixed orders are refused; unsettled numeric dates get a warning.
- An exported tracker can be re-imported next week without formula guards breaking values.
