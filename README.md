# Overdue-Invoice Chaser (Free Browser AR Aging & Reminder Workbench)

A 100% browser-only Accounts Receivable aging and follow-up tool for freelancers, studios, and small agencies. Paste or drop an invoice CSV to group unpaid balances into 4 aging buckets (`1–7d`, `8–21d`, `22–45d`, `46+d`), generate tone-escalating payment reminders, copy a team/Slack digest, and export an updated tracker CSV with today's reminder dates stamped.

- **Zero backend / zero uploads:** Runs locally in your browser.
- **Companion `$10` n8n Automation Pack:** Want weekday autopilot directly on Google Sheets, Gmail Drafts/Send, AI personalization, and scheduled Slack digests? Available on Payhip (`https://payhip.com/b/tWJUD`).

## Local Test & Build

```bash
npm test
npm run build
```

Deploy `public/` via Cloudflare Workers Static Assets (`wrangler.jsonc`) or connect `Shoomaii/overdue-invoice-chaser` directly in Cloudflare Dashboard → Workers & Pages.
