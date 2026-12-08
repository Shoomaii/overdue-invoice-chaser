import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const engineSource = fs.readFileSync(path.join(ROOT, 'src', 'chaser.mjs'), 'utf8')
  .replace(/^export\s+/gm, '');

const RAW_PAYHIP_URL = process.env.PAYHIP_URL || 'https://payhip.com/b/tWJUD';
if (!/^https:\/\/[^\s"'<>]+$/.test(RAW_PAYHIP_URL)) {
  throw new Error(`Invalid PAYHIP_URL: ${RAW_PAYHIP_URL}`);
}
const PAYHIP_URL = RAW_PAYHIP_URL;
const CONTACT_EMAIL = process.env.CONTACT_EMAIL || '';
if (CONTACT_EMAIL && !/^[^\s@"'<>?]+@[^\s@"'<>?]+\.[a-z]{2,}$/i.test(CONTACT_EMAIL)) {
  throw new Error(`Invalid CONTACT_EMAIL: ${CONTACT_EMAIL}`);
}
// No personal address is baked into the public page: without SERVICE_URL or CONTACT_EMAIL the setup offer is hidden.
const SERVICE_URL = process.env.SERVICE_URL || (CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}?subject=Done-with-you%20invoice%20chaser%20setup%20(%24129)&body=Hi%2C%20I%27d%20like%20the%20done-with-you%20setup.%20n8n%20cloud%20or%20self-hosted%3A%20%0AApprox.%20open%20invoices%3A%20` : '');
if (SERVICE_URL && !/^(https:\/\/|mailto:)[^\s"'<>]+$/.test(SERVICE_URL)) {
  throw new Error(`Invalid SERVICE_URL: ${SERVICE_URL}`);
}

function renderHtml({ isPro = false } = {}) {
  const title = isPro
    ? 'Overdue-Invoice Chaser Pro — Offline AR Aging &amp; 4-Stage Reminder Tool'
    : 'Overdue-Invoice Chaser — Free Browser AR Aging &amp; 4-Stage Reminder Tool';
  const fontsBlock = isPro
    ? ''
    : `  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700;800&family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <meta name="description" content="Paste or drop an invoice CSV to see multi-currency AR aging buckets, generate 4-stage tone-escalating payment reminders, copy a Slack summary, and download an updated tracker CSV in your browser." />
${fontsBlock}  <style>
    :root {
      --bg: #f3f5f1;
      --surface: #ffffff;
      --surface-alt: #f7f9f6;
      --forest: #0e3b2e;
      --forest-deep: #092920;
      --emerald: #0f7650;
      --emerald-hover: #0b5f40;
      --emerald-tint: #ebf7f1;
      --emerald-line: #b6e2cc;
      --amber: #b45309;
      --amber-tint: #fdf4e7;
      --amber-line: #f3cf9b;
      --rose: #b91c1c;
      --rose-tint: #fee8e7;
      --rose-line: #f6bab6;
      --blue: #1d4ed8;
      --blue-tint: #e8f1ff;
      --blue-line: #b4cef9;
      --ink: #16211c;
      --ink-soft: #44534c;
      --ink-muted: #687770;
      --border: #cfd8d1;
      --border-soft: #e2e8e3;
      --display: "Bricolage Grotesque", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --sans: "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      --mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }

    * { box-sizing: border-box; }

    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: var(--sans);
      font-size: 15px;
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }

    .topbar {
      background: var(--forest);
      color: #f4faf6;
      border-bottom: 1px solid var(--forest-deep);
    }
    .topbar-inner {
      max-width: 1120px;
      margin: 0 auto;
      padding: 13px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-family: var(--display);
      font-weight: 800;
      font-size: 17px;
      letter-spacing: -0.02em;
      color: #ffffff;
      white-space: nowrap;
    }
    .brand-icon {
      width: 28px;
      height: 28px;
      border-radius: 6px;
      background: #22c55e;
      color: #06281e;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .top-nav {
      display: flex;
      align-items: center;
      gap: 18px;
      flex-wrap: wrap;
    }
    .top-link {
      background: none;
      border: none;
      padding: 2px 0;
      color: #cde8da;
      font-family: var(--sans);
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      white-space: nowrap;
      border-bottom: 1.5px solid transparent;
      transition: color 0.14s ease, border-color 0.14s ease;
    }
    .top-link:hover {
      color: #ffffff;
      border-bottom-color: #4ade80;
    }

    .wrap {
      max-width: 1120px;
      margin: 0 auto;
      padding: 28px 20px 64px;
    }

    .hero {
      max-width: 760px;
      margin-bottom: 22px;
    }
    h1 {
      margin: 0 0 8px;
      font-family: var(--display);
      font-weight: 800;
      font-size: clamp(26px, 3.8vw, 37px);
      line-height: 1.1;
      letter-spacing: -0.03em;
      color: var(--forest);
    }
    .lead {
      margin: 0;
      color: var(--ink-soft);
      font-size: 15.5px;
      line-height: 1.55;
    }

    .workbench-shell {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      box-shadow: 0 2px 6px rgba(14, 59, 46, 0.05), 0 12px 28px -16px rgba(14, 59, 46, 0.14);
      overflow: hidden;
    }
    .workbench {
      display: grid;
      grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
    }
    @media (max-width: 860px) {
      .workbench { grid-template-columns: 1fr; }
    }

    .pane {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    #csvPane {
      border-right: 1px solid var(--border);
    }
    @media (max-width: 860px) {
      #csvPane {
        border-right: none;
        border-bottom: 1px solid var(--border);
      }
    }
    .pane.dragover textarea {
      background: #edf8f2;
    }

    .pane-head {
      padding: 11px 15px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      background: var(--emerald-tint);
      border-bottom: 1px solid var(--emerald-line);
    }
    .pane-head.settings-head {
      background: var(--surface-alt);
      border-bottom-color: var(--border-soft);
    }
    .pane-title {
      margin: 0;
      font-family: var(--display);
      font-size: 15.5px;
      font-weight: 700;
      color: var(--ink);
    }
    .pane-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }
    .pane-count {
      font-family: var(--mono);
      font-size: 12px;
      font-weight: 600;
      color: var(--ink-soft);
      white-space: nowrap;
    }

    .file-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 5px 10px;
      border-radius: 5px;
      border: 1px solid var(--border);
      background: #ffffff;
      color: var(--ink);
      font-family: var(--sans);
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: border-color 0.14s ease, background 0.14s ease;
    }
    .file-btn:hover { border-color: var(--forest); background: var(--surface-alt); }
    .file-btn input { display: none; }

    textarea#csvText {
      width: 100%;
      min-height: 225px;
      flex: 1;
      border: none;
      padding: 13px 15px;
      resize: vertical;
      font-family: var(--mono);
      font-size: 12.5px;
      line-height: 1.55;
      color: var(--ink);
      background: var(--surface);
      outline: none;
    }
    textarea#csvText:focus { background: #fbfdfb; }
    .pane-foot {
      padding: 7px 15px;
      border-top: 1px solid var(--border-soft);
      background: var(--surface-alt);
      font-size: 12px;
      color: var(--ink-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .settings-grid {
      padding: 14px 16px;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 11px 12px;
    }
    @media (max-width: 480px) {
      .settings-grid { grid-template-columns: 1fr; }
    }
    .field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .field.full { grid-column: 1 / -1; }
    .field label {
      font-size: 12px;
      font-weight: 700;
      color: var(--ink-soft);
    }
    .field input {
      width: 100%;
      min-width: 0;
      padding: 7px 10px;
      border: 1px solid var(--border);
      border-radius: 5px;
      font-family: var(--sans);
      font-size: 13.5px;
      color: var(--ink);
      background: #ffffff;
    }
    .field input:focus {
      outline: none;
      border-color: var(--emerald);
      box-shadow: 0 0 0 2px rgba(15, 118, 80, 0.14);
    }

    .action-bar {
      padding: 12px 16px;
      border-top: 1px solid var(--border);
      background: var(--surface-alt);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .btn-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 14px;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: #ffffff;
      color: var(--ink);
      font-family: var(--sans);
      font-size: 13.5px;
      font-weight: 700;
      cursor: pointer;
      text-decoration: none;
      white-space: nowrap;
      transition: background 0.14s ease, border-color 0.14s ease, transform 0.08s ease;
    }
    .btn:hover:not(:disabled) { background: var(--surface-alt); border-color: var(--forest); }
    .btn:active:not(:disabled) { transform: translateY(1px); }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-primary {
      background: var(--emerald);
      border-color: var(--emerald);
      color: #ffffff;
    }
    .btn-primary:hover:not(:disabled) {
      background: var(--emerald-hover);
      border-color: var(--emerald-hover);
    }
    .btn-light {
      background: #ffffff;
      border-color: #ffffff;
      color: var(--forest);
    }
    .btn-light:hover { background: var(--emerald-tint); border-color: var(--emerald-tint); }
    .btn-sm {
      padding: 5px 10px;
      font-size: 12.5px;
    }

    .results { margin-top: 22px; }
    .hidden { display: none !important; }

    .notice {
      padding: 11px 14px;
      border-radius: 6px;
      margin-bottom: 12px;
      font-size: 13.5px;
      border: 1px solid var(--border);
      background: var(--surface);
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .notice-err { background: var(--rose-tint); border-color: var(--rose-line); color: #7f1d1d; }
    .notice-warn { background: var(--amber-tint); border-color: var(--amber-line); color: #78350f; }
    .notice-info { background: var(--blue-tint); border-color: var(--blue-line); color: #1e3a8a; }
    .notice ul { margin: 6px 0 0 18px; padding: 0; }
    .btn.is-disabled, .tab:disabled { opacity: 0.45; cursor: not-allowed; pointer-events: none; }

    .aging-panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
      margin-bottom: 16px;
    }
    .aging-head {
      padding: 13px 16px;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      flex-wrap: wrap;
      border-bottom: 1px solid var(--border-soft);
      background: var(--surface-alt);
    }
    .aging-total {
      font-family: var(--display);
      font-size: 20px;
      font-weight: 800;
      color: var(--forest);
      letter-spacing: -0.02em;
      overflow-wrap: anywhere;
    }
    .aging-meta {
      font-size: 13px;
      color: var(--ink-soft);
    }
    .bucket-row {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      border-bottom: 1px solid var(--border-soft);
    }
    .bucket-row:last-child { border-bottom: none; }
    @media (max-width: 680px) {
      .bucket-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    .bucket-cell {
      padding: 12px 15px;
      border-right: 1px solid var(--border-soft);
      min-width: 0;
    }
    .bucket-cell:last-child { border-right: none; }
    @media (max-width: 680px) {
      .bucket-cell:nth-child(2n) { border-right: none; }
      .bucket-cell:nth-child(1), .bucket-cell:nth-child(2) { border-bottom: 1px solid var(--border-soft); }
    }
    .bucket-label {
      font-size: 11.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--ink-muted);
    }
    .bucket-val {
      margin-top: 3px;
      font-family: var(--mono);
      font-size: 15px;
      font-weight: 700;
      color: var(--ink);
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .bucket-sub {
      font-size: 12px;
      color: var(--ink-soft);
    }

    .export-panel {
      margin-bottom: 16px;
      padding: 14px 18px;
      background: var(--surface);
      border: 1px solid var(--emerald-line);
      border-left: 4px solid var(--emerald);
      border-radius: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }
    .export-meta {
      font-size: 13px;
      color: var(--ink-soft);
    }

    .queue-panel {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
    }
    .queue-toolbar {
      padding: 10px 14px;
      border-bottom: 1px solid var(--border-soft);
      background: var(--surface-alt);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .tabs { display: flex; gap: 6px; flex-wrap: wrap; }
    .tab {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
      border-radius: 5px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--ink-soft);
      font-family: var(--sans);
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .tab:hover { background: #e8eee9; color: var(--ink); }
    .tab.active { background: var(--forest); color: #ffffff; }
    .tab-num {
      font-family: var(--mono);
      font-size: 11.5px;
      padding: 1px 6px;
      border-radius: 99px;
      background: rgba(22, 33, 28, 0.08);
    }
    .tab.active .tab-num { background: rgba(255, 255, 255, 0.2); color: #ffffff; }
    .search-box {
      padding: 6px 10px;
      border-radius: 5px;
      border: 1px solid var(--border);
      background: #ffffff;
      font-family: var(--sans);
      font-size: 13px;
      min-width: 190px;
      max-width: 100%;
    }

    .inv-item {
      padding: 14px 16px;
      border-bottom: 1px solid var(--border-soft);
    }
    .inv-item:last-child { border-bottom: none; }
    .inv-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
    }
    .inv-left {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      min-width: 0;
      flex: 1 1 280px;
    }
    .inv-left > div {
      min-width: 0;
      flex: 1;
    }
    .inv-check {
      margin-top: 4px;
      width: 16px;
      height: 16px;
      accent-color: var(--emerald);
      cursor: pointer;
      flex-shrink: 0;
    }
    .inv-title {
      font-weight: 700;
      color: var(--ink);
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .inv-sub {
      font-size: 13px;
      color: var(--ink-soft);
      margin-top: 2px;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .inv-sub code {
      font-family: var(--mono);
      font-size: 12px;
      background: var(--surface-alt);
      padding: 1px 4px;
      border-radius: 3px;
    }

    .badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 4px;
      font-family: var(--mono);
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
      vertical-align: middle;
    }
    .b-s1 { background: var(--emerald-tint); color: var(--emerald); border: 1px solid var(--emerald-line); }
    .b-s2 { background: var(--blue-tint); color: var(--blue); border: 1px solid var(--blue-line); }
    .b-s3 { background: var(--amber-tint); color: var(--amber); border: 1px solid var(--amber-line); }
    .b-s4 { background: var(--rose-tint); color: var(--rose); border: 1px solid var(--rose-line); }
    .b-skip { background: var(--surface-alt); color: var(--ink-soft); border: 1px solid var(--border); }

    .draft-box {
      margin-top: 10px;
      padding: 11px 13px;
      background: var(--surface-alt);
      border: 1px solid var(--border-soft);
      border-radius: 6px;
      font-size: 13px;
    }
    .draft-subj {
      font-weight: 700;
      color: var(--ink);
      margin-bottom: 6px;
      overflow-wrap: anywhere;
      word-break: break-word;
    }
    .draft-body {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      word-break: break-word;
      font-family: var(--sans);
      font-size: 13px;
      line-height: 1.5;
      color: var(--ink-soft);
    }

    .pager {
      padding: 10px 14px;
      border-top: 1px solid var(--border-soft);
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      font-size: 12.5px;
      color: var(--ink-soft);
      background: var(--surface-alt);
    }

    .pro-banner {
      margin-top: 18px;
      padding: 16px 18px;
      background: var(--forest);
      color: #f0faf4;
      border-radius: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      flex-wrap: wrap;
    }
    .pro-banner-copy { max-width: 700px; }
    .pro-banner h3 {
      margin: 0 0 4px;
      font-family: var(--display);
      font-size: 16.5px;
      font-weight: 700;
      color: #ffffff;
    }
    .pro-banner p {
      margin: 0;
      font-size: 13.5px;
      color: #cce7d8;
    }

    .help {
      margin-top: 40px;
      padding-top: 22px;
      border-top: 2px solid var(--forest);
    }
    .help h2 {
      margin: 0 0 18px;
      font-family: var(--display);
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--forest);
    }
    .help-list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 20px 32px;
    }
    @media (max-width: 740px) {
      .help-list { grid-template-columns: 1fr; gap: 18px; }
    }
    .help-item {
      padding-top: 14px;
      border-top: 1px solid var(--border);
    }
    .help-item-head {
      display: flex;
      align-items: baseline;
      gap: 9px;
      margin-bottom: 5px;
    }
    .help-idx {
      font-family: var(--mono);
      font-size: 12px;
      font-weight: 700;
      color: var(--emerald);
      flex-shrink: 0;
    }
    .help-item h3 {
      margin: 0;
      font-family: var(--display);
      font-size: 16px;
      font-weight: 700;
      color: var(--ink);
    }
    .help-item p {
      margin: 0;
      font-size: 14px;
      color: var(--ink-soft);
      line-height: 1.58;
    }
    .help-item code {
      font-family: var(--mono);
      font-size: 12.5px;
      background: #e6ede8;
      padding: 1px 4px;
      border-radius: 3px;
    }

    footer {
      margin-top: 42px;
      padding-top: 16px;
      border-top: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      font-size: 12.5px;
      color: var(--ink-muted);
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <span class="brand-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
        </span>
        <span>Overdue-Invoice Chaser</span>
      </div>
      <nav class="top-nav">
        <button class="top-link" type="button" id="topSampleBtn">Load sample invoices</button>
        <a class="top-link" href="#help">How it works</a>${isPro ? '' : `
        <a class="top-link" href="${PAYHIP_URL}" target="_blank" rel="noopener">n8n Autopilot ($10, 13 working nodes)</a>`}
      </nav>
    </div>
  </header>

  <main class="wrap">
    <section class="hero">
      <h1>See what is overdue and send the right follow-up in minutes.</h1>
      <p class="lead">Drop your invoice CSV to group unpaid balances into 4 aging buckets, generate tone-escalating reminders you can copy or open in Gmail right away, and export an updated tracker log. Everything runs locally in your browser.</p>
    </section>

    <div class="workbench-shell">
      <div class="workbench">
        <div class="pane" id="csvPane">
          <div class="pane-head">
            <h2 class="pane-title">Invoice CSV</h2>
            <div class="pane-actions">
              <span class="pane-count" id="rowCount">0 rows</span>
              <label class="file-btn">
                Upload .csv
                <input id="csvFile" type="file" accept=".csv,text/csv" />
              </label>
            </div>
          </div>
          <textarea id="csvText" spellcheck="false" placeholder="Invoice ID,Client Name,Client Email,Amount,Currency,Due Date,Status,Payment Link,Reminder Count,Last Reminded,Last Stage,Notes"></textarea>
          <div class="pane-foot" id="fileName">Drop a .csv onto this editor, paste rows above, or load sample invoices</div>
        </div>

        <div class="pane">
          <div class="pane-head settings-head">
            <h2 class="pane-title">Reminder settings</h2>
          </div>
          <div class="settings-grid">
            <div class="field">
              <label for="senderName">Your name</label>
              <input id="senderName" type="text" value="" placeholder="Signs every reminder, e.g. Alex Rivera" autocomplete="name" />
            </div>
            <div class="field">
              <label for="companyName">Company name</label>
              <input id="companyName" type="text" value="" placeholder="Optional, e.g. Northstar Studio LLC" autocomplete="organization" />
            </div>
            <div class="field">
              <label for="cooldownDays">Cooldown (days)</label>
              <input id="cooldownDays" type="number" min="0" max="365" value="5" />
            </div>
            <div class="field">
              <label for="defaultCurrency">Default currency</label>
              <input id="defaultCurrency" type="text" maxlength="6" value="USD" />
            </div>
            <div class="field full">
              <label for="lateFeeNote">Late-fee note (Stages 3 &amp; 4 only, optional)</label>
              <input id="lateFeeNote" type="text" value="" placeholder="Only if your contract has one, e.g. Balances past 30 days may incur a 1.5% monthly late fee per our agreement." />
            </div>
          </div>
        </div>
      </div>

      <div class="action-bar">
        <div class="btn-row">
          <button id="analyzeBtn" class="btn btn-primary" type="button">Analyze invoices</button>
          <button id="sampleBtn" class="btn" type="button">Load sample invoices</button>
          <button id="clearBtn" class="btn" type="button">Clear</button>
        </div>
        <span style="font-size:12.5px;color:var(--ink-muted);">100% client-side. No uploads, no account required.</span>
      </div>
    </div>

    <section id="results" class="results hidden">
      <div id="alertsBox"></div>

      <div class="aging-panel hidden" id="agingPanel">
        <div class="aging-head">
          <div>
            <div class="aging-total" id="agingTotal"></div>
            <div class="aging-meta" id="agingMeta"></div>
          </div>
          <div class="aging-meta" id="asOfLabel"></div>
        </div>
        <div id="bucketRows"></div>
      </div>

      <div class="export-panel" id="exportCard">
        <div>
          <strong>${isPro ? 'Exports &amp; tracker update' : 'Free exports &amp; tracker update'}</strong>
          <div class="export-meta" id="stampInfo">Check each invoice you send, then download an updated CSV with today&apos;s reminder dates and counts stamped.</div>
        </div>
        <div class="btn-row">
          <button id="copyDigestBtn" class="btn" type="button" disabled>Copy Slack / team digest</button>
          <button id="dlUpdatedCsvBtn" class="btn btn-primary" type="button" disabled>Download updated-invoice-log.csv</button>
        </div>
      </div>

      <div class="queue-panel">
        <div class="queue-toolbar">
          <div class="tabs" id="filterTabs"></div>
          <input id="filterSearch" class="search-box" type="search" placeholder="Filter by client or invoice..." />
        </div>
        <div id="queueList"></div>
        <div class="pager hidden" id="pagerBar">
          <span id="pagerInfo"></span>
          <button id="showMoreBtn" class="btn btn-sm" type="button">Show next 100</button>
        </div>
      </div>
${isPro ? '' : `
      <div class="pro-banner" id="payhipCta">
        <div class="pro-banner-copy">
          <h3>Want this running automatically every weekday? ($10 n8n workflow, 13 working nodes)</h3>
          <p>The free tool handles manual CSV batches right here. If you do not want to export CSVs and send follow-ups by hand, the $10 n8n pack (13 working nodes) connects directly to Google Sheets, uses AI to tailor each email around your Notes column (with built-in fallback), creates Gmail Drafts or auto-sends, writes reminder dates back to your sheet, and posts a scheduled Slack AR digest.</p>
        </div>
        <a class="btn btn-light" href="${PAYHIP_URL}" target="_blank" rel="noopener">Get n8n Automation Pack ($10, 13 working nodes)</a>
      </div>
      ${SERVICE_URL ? `<div id="serviceCta" style="margin-top:12px;padding:12px 14px;border:1px dashed #cbd5e1;border-radius:10px;font-size:13.5px;">
        <strong>Want it set up for you?</strong> I'll install the workflow in your n8n, connect your Google Sheet, Gmail and Slack, test it on your real invoices in Draft mode, and walk you through it on a short call. <strong>Flat $129.</strong>
        <a href="${SERVICE_URL}" ${SERVICE_URL.startsWith('mailto:') ? '' : 'target="_blank" rel="noopener"'} style="font-weight:600;">Book a done-with-you setup &rarr;</a>
      </div>` : ''}`}
    </section>

    <section class="help" id="help">
      <h2>How it works</h2>
      <div class="help-list">
        <article class="help-item">
          <div class="help-item-head">
            <span class="help-idx">01</span>
            <h3>4-stage tone escalation</h3>
          </div>
          <p>Overdue invoices are sorted automatically into <code>1-7d</code> Friendly Nudge, <code>8-21d</code> Firm Follow-Up, <code>22-45d</code> Past-Due Notice, and <code>46+d</code> Final Notice, with your optional late-fee clause added only on Stages 3 and 4.</p>
        </article>
        <article class="help-item">
          <div class="help-item-head">
            <span class="help-idx">02</span>
            <h3>Cooldown &amp; status safety</h3>
          </div>
          <p>Rows marked <code>Paid</code>, <code>Void</code>, <code>Cancelled</code>, <code>Paused</code>, or <code>Disputed</code> are skipped automatically, along with invoices not due yet or reminded inside your cooldown window.</p>
        </article>
        <article class="help-item">
          <div class="help-item-head">
            <span class="help-idx">03</span>
            <h3>Multi-currency &amp; real spreadsheets</h3>
          </div>
          <p>Totals are calculated in exact integer cents per currency (never mixing USD and EUR) and handle ISO dates, US dates, Excel serial dates, and both US and European number formats.</p>
        </article>
        <article class="help-item">
          <div class="help-item-head">
            <span class="help-idx">04</span>
            <h3>${isPro ? '100% offline AR workflow' : 'Manual now, automated when ready'}</h3>
          </div>
          <p>${isPro ? 'Use this offline workbook anytime for weekly AR check-ins using <strong>Copy email</strong> or <strong>Open in email app</strong>, then download your updated tracker CSV with reminder dates and counts stamped automatically.' : 'Use this page free for weekly AR check-ins using <strong>Copy email</strong> or <strong>Open in email app</strong>, then download your updated tracker CSV. Upgrade to the $10 n8n workflow (13 working nodes) only if you want weekday autopilot directly on Google Sheets, Gmail, and Slack.'}</p>
        </article>
      </div>
    </section>

    <footer>
      <span>Overdue-Invoice Chaser</span>
      <span>Runs locally in your browser. Nothing is uploaded to any server.</span>
    </footer>
  </main>

  <script>
  (() => {
    ${engineSource}

    const PAGE_SIZE = 100;
    const csvText = document.getElementById('csvText');
    const csvFile = document.getElementById('csvFile');
    const csvPane = document.getElementById('csvPane');
    const fileName = document.getElementById('fileName');
    const rowCount = document.getElementById('rowCount');
    const senderNameEl = document.getElementById('senderName');
    const companyNameEl = document.getElementById('companyName');
    const cooldownDaysEl = document.getElementById('cooldownDays');
    const defaultCurrencyEl = document.getElementById('defaultCurrency');
    const lateFeeNoteEl = document.getElementById('lateFeeNote');
    const analyzeBtn = document.getElementById('analyzeBtn');
    const resultsEl = document.getElementById('results');
    const alertsBox = document.getElementById('alertsBox');
    const agingPanel = document.getElementById('agingPanel');
    const agingTotal = document.getElementById('agingTotal');
    const agingMeta = document.getElementById('agingMeta');
    const asOfLabel = document.getElementById('asOfLabel');
    const bucketRows = document.getElementById('bucketRows');
    const stampInfo = document.getElementById('stampInfo');
    const copyDigestBtn = document.getElementById('copyDigestBtn');
    const dlUpdatedCsvBtn = document.getElementById('dlUpdatedCsvBtn');
    const exportCard = document.getElementById('exportCard');
    const queuePanel = document.querySelector('.queue-panel');
    const filterTabs = document.getElementById('filterTabs');
    const filterSearch = document.getElementById('filterSearch');
    const queueList = document.getElementById('queueList');
    const pagerBar = document.getElementById('pagerBar');
    const pagerInfo = document.getElementById('pagerInfo');
    const showMoreBtn = document.getElementById('showMoreBtn');

    let lastAnalysis = null;
    let stampedRowIndices = new Set();
    let activeFilter = 'ready';
    let searchQuery = '';
    let visibleLimit = PAGE_SIZE;
    let loadToken = 0;
    let activeLoadToken = null;
    let countTimer = null;

    function escHtml(s) {
      return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function updateRowCount() {
      const parsed = parseCsvWithLines(csvText.value);
      if (parsed.error) {
        rowCount.textContent = 'csv error';
        return;
      }
      const n = parsed.rows.length > 0 ? Math.max(0, parsed.rows.length - 1) : 0;
      rowCount.textContent = n === 1 ? '1 row' : n + ' rows';
    }

    function scheduleRowCount() {
      clearTimeout(countTimer);
      countTimer = setTimeout(updateRowCount, 120);
    }

    function setQueueControlsDisabled(disabled) {
      queueList.querySelectorAll('button[data-copy-idx], input[data-stamp-idx]').forEach(el => {
        el.disabled = disabled;
        if (disabled && el.type === 'checkbox') el.checked = false;
      });
      queueList.querySelectorAll('a[data-mailto-idx]').forEach(a => {
        if (disabled) {
          a.classList.add('is-disabled');
          a.setAttribute('aria-disabled', 'true');
        } else if (a.dataset.mailtoAllowed === 'true') {
          a.classList.remove('is-disabled');
          a.removeAttribute('aria-disabled');
        }
      });
      filterTabs.querySelectorAll('button').forEach(btn => { btn.disabled = disabled; });
      showMoreBtn.disabled = disabled;
    }

    function invalidateAnalysis(reason = 'Inputs changed — click "Analyze invoices" to refresh reminders before copying or exporting.', tone = 'warn') {
      lastAnalysis = null;
      stampedRowIndices = new Set();
      copyDigestBtn.disabled = true;
      dlUpdatedCsvBtn.disabled = true;
      setQueueControlsDisabled(true);
      stampInfo.textContent = 'Inputs changed — click "Analyze invoices" to refresh before stamping or exporting.';
      if (!resultsEl.classList.contains('hidden')) {
        if (reason) {
          const cls = tone === 'err' ? 'notice notice-err' : 'notice notice-warn';
          const prefix = tone === 'err' ? 'File read error:' : 'Results out of date:';
          alertsBox.innerHTML = \`<div class="\${cls}"><strong>\${prefix}</strong> \${escHtml(reason)}</div>\`;
        } else {
          alertsBox.innerHTML = '';
        }
      }
    }

    function trackerBlocked(res) {
      return Boolean(res && res.overflowLines && res.overflowLines.length);
    }

    function updateStampInfo() {
      if (!lastAnalysis) return;
      if (trackerBlocked(lastAnalysis)) {
        stampInfo.textContent = \`Fix line\${lastAnalysis.overflowLines.length === 1 ? '' : 's'} \${lastAnalysis.overflowLines.slice(0, 10).join(', ')} first (more values than headers): the updated CSV would drop or misplace those values.\`;
        return;
      }
      const totalReady = lastAnalysis.ready.length;
      const marked = stampedRowIndices.size;
      if (totalReady === 0) {
        stampInfo.textContent = 'No reminders due today; you can still copy the Slack AR summary or download your CSV.';
      } else {
        stampInfo.textContent = \`\${marked} of \${totalReady} ready invoice\${totalReady === 1 ? '' : 's'} checked to stamp with today's reminder date (\${lastAnalysis.todayIso}) when downloading updated-invoice-log.csv.\`;
      }
    }

    csvText.addEventListener('input', () => {
      loadToken += 1;
      activeLoadToken = null;
      analyzeBtn.disabled = false;
      invalidateAnalysis();
      scheduleRowCount();
    });

    for (const el of [senderNameEl, companyNameEl, cooldownDaysEl, defaultCurrencyEl, lateFeeNoteEl]) {
      el.addEventListener('input', () => invalidateAnalysis());
    }

    async function loadFile(file) {
      if (!file) return;
      const token = ++loadToken;
      activeLoadToken = token;
      analyzeBtn.disabled = true;
      invalidateAnalysis('Loading CSV — wait for load to finish, then click "Analyze invoices".');
      fileName.textContent = 'Loading: ' + file.name + '...';
      try {
        const text = await file.text();
        if (loadToken !== token) return;
        csvText.value = text;
        fileName.textContent = 'Loaded: ' + file.name;
        updateRowCount();
        invalidateAnalysis('Replacement CSV loaded — click "Analyze invoices" to refresh.');
      } catch (err) {
        if (loadToken !== token) return;
        fileName.textContent = 'Failed to read: ' + file.name;
        invalidateAnalysis('Failed to read CSV file — check permissions and try again.', 'err');
      } finally {
        if (activeLoadToken === token) {
          activeLoadToken = null;
          analyzeBtn.disabled = false;
        }
        csvFile.value = '';
      }
    }

    csvFile.addEventListener('change', () => loadFile(csvFile.files && csvFile.files[0]));
    csvPane.addEventListener('dragover', (e) => {
      e.preventDefault();
      csvPane.classList.add('dragover');
    });
    csvPane.addEventListener('dragleave', () => csvPane.classList.remove('dragover'));
    csvPane.addEventListener('drop', (e) => {
      e.preventDefault();
      csvPane.classList.remove('dragover');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      loadFile(file);
    });

    function downloadText(filename, content, mime) {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function flashBtnLabel(btn, label, originalLabel) {
      if (btn._copyTimer) clearTimeout(btn._copyTimer);
      btn.textContent = label;
      btn._copyTimer = setTimeout(() => {
        btn.textContent = originalLabel;
        btn._copyTimer = null;
      }, 1600);
    }

    async function copyText(text, btn, originalLabel) {
      let ok = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          ok = true;
        }
      } catch {
        ok = false;
      }
      if (!ok) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        try {
          ta.select();
          ok = Boolean(document.execCommand('copy'));
        } catch {
          ok = false;
        } finally {
          ta.remove();
        }
      }
      flashBtnLabel(btn, ok ? 'Copied!' : 'Copy failed', originalLabel);
      return ok;
    }

    function renderQueue(res) {
      const q = searchQuery.trim().toLowerCase();
      let items = [];
      if (activeFilter === 'skipped') {
        items = res.skipped.map(s => ({ isSkipped: true, data: s }));
      } else {
        const readyFiltered = res.ready.filter(r => {
          if (activeFilter === 'ready') return true;
          return activeFilter === ('stage' + r.stage);
        });
        items = readyFiltered.map(r => ({ isSkipped: false, data: r }));
      }

      if (q) {
        items = items.filter(({ data }) => {
          const blob = \`\${data.invoiceId} \${data.clientName} \${data.clientEmail} \${data.amountFormatted} \${data.notes || ''} \${data.reason || ''}\`.toLowerCase();
          return blob.includes(q);
        });
      }

      const slice = items.slice(0, visibleLimit);
      if (slice.length === 0) {
        queueList.innerHTML = '<div class="inv-item" style="color:var(--ink-muted);">No matching invoices in this tab.</div>';
        pagerBar.classList.add('hidden');
        return;
      }

      const MAX_MAILTO_LEN = 1900;
      queueList.innerHTML = slice.map(({ isSkipped, data }) => {
        if (isSkipped) {
          return \`
            <div class="inv-item">
              <div class="inv-top">
                <div class="inv-left">
                  <div>
                    <div class="inv-title"><span class="badge b-skip">SKIPPED</span> \${escHtml(data.clientName)} &mdash; <code>\${escHtml(data.invoiceId)}</code></div>
                    <div class="inv-sub">\${escHtml(data.amountFormatted)} &middot; Due \${escHtml(data.dueDate || '-')} &middot; \${escHtml(data.reason)}</div>
                  </div>
                </div>
              </div>
            </div>\`;
        }
        const checked = stampedRowIndices.has(data.rowIndex) ? 'checked' : '';
        const badgeCls = 'b-s' + data.stage;
        const payLinkHtml = data.paymentLink
          ? \` &middot; <a href="\${escHtml(data.paymentLink)}" target="_blank" rel="noopener" style="color:var(--emerald);font-weight:600;">Payment link</a>\`
          : '';
        const mailtoOk = Boolean(data.mailtoHref) && data.mailtoHref.length <= MAX_MAILTO_LEN;
        const mailtoHtml = mailtoOk
          ? \`<a class="btn btn-sm btn-primary" href="\${escHtml(data.mailtoHref)}" data-mailto-idx="\${data.rowIndex}" data-mailto-allowed="true">Open in email app</a>\`
          : \`<a class="btn btn-sm btn-primary is-disabled" href="#mailto-too-long" aria-disabled="true" data-mailto-idx="\${data.rowIndex}" data-mailto-allowed="false" title="Email text is too long for mailto links — use Copy email instead">Too long for mailto</a>\`;
        return \`
          <div class="inv-item" data-row-index="\${data.rowIndex}">
            <div class="inv-top">
              <div class="inv-left">
                <input class="inv-check" type="checkbox" \${checked} data-stamp-idx="\${data.rowIndex}" aria-label="Mark Invoice \${escHtml(data.invoiceId)} as reminded" />
                <div>
                  <div class="inv-title"><span class="badge \${badgeCls}">\${escHtml(data.shortStageLabel)}</span> \${escHtml(data.clientName)} &mdash; <code>\${escHtml(data.invoiceId)}</code> &middot; \${escHtml(data.amountFormatted)}</div>
                  <div class="inv-sub">\${escHtml(data.clientEmail)} &middot; Due \${escHtml(data.dueDate)} (\${data.daysOverdue}d overdue) &middot; Prior reminders: \${data.reminderCount}\${payLinkHtml}</div>
                </div>
              </div>
              <div class="btn-row">
                <button class="btn btn-sm" type="button" data-copy-idx="\${data.rowIndex}">Copy email</button>
                \${mailtoHtml}
              </div>
            </div>
            <div class="draft-box">
              <div class="draft-subj">Subject: \${escHtml(data.emailSubject)}</div>
              <pre class="draft-body">\${escHtml(data.emailBody)}</pre>
            </div>
          </div>\`;
      }).join('');

      const byRowIdx = new Map(res.ready.map(r => [r.rowIndex, r]));

      queueList.querySelectorAll('[data-stamp-idx]').forEach(cb => {
        cb.addEventListener('change', () => {
          if (!lastAnalysis) return;
          const idx = Number(cb.dataset.stampIdx);
          if (cb.checked) stampedRowIndices.add(idx);
          else stampedRowIndices.delete(idx);
          updateStampInfo();
        });
      });

      queueList.querySelectorAll('[data-copy-idx]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!lastAnalysis) return;
          const item = byRowIdx.get(Number(btn.dataset.copyIdx));
          if (!item) return;
          const fullText = \`To: \${item.clientEmail}\nSubject: \${item.emailSubject}\n\n\${item.emailBody}\`;
          const copied = await copyText(fullText, btn, 'Copy email');
          if (copied && lastAnalysis) {
            stampedRowIndices.add(item.rowIndex);
            const cb = queueList.querySelector(\`[data-stamp-idx="\${item.rowIndex}"]\`);
            if (cb) cb.checked = true;
            updateStampInfo();
          }
        });
      });

      queueList.querySelectorAll('[data-mailto-idx]').forEach(link => {
        link.addEventListener('click', (e) => {
          if (!lastAnalysis || link.dataset.mailtoAllowed !== 'true') {
            e.preventDefault();
            return;
          }
          const idx = Number(link.dataset.mailtoIdx);
          stampedRowIndices.add(idx);
          const cb = queueList.querySelector(\`[data-stamp-idx="\${idx}"]\`);
          if (cb) cb.checked = true;
          updateStampInfo();
        });
      });

      showMoreBtn.disabled = false;
      if (items.length > slice.length) {
        pagerBar.classList.remove('hidden');
        pagerInfo.textContent = \`Showing \${slice.length} of \${items.length} invoices\`;
      } else {
        pagerBar.classList.add('hidden');
      }
    }

    function renderAnalysis(res, { resetStamps = true } = {}) {
      resultsEl.classList.remove('hidden');

      if (res.parseErrors.length > 0) {
        lastAnalysis = null;
        stampedRowIndices = new Set();
        alertsBox.innerHTML = \`<div class="notice notice-err"><strong>CSV error:</strong><ul>\${res.parseErrors.map(e => \`<li>\${escHtml(e)}</li>\`).join('')}</ul></div>\`;
        agingPanel.classList.add('hidden');
        exportCard.classList.add('hidden');
        queuePanel.classList.add('hidden');
        copyDigestBtn.disabled = true;
        dlUpdatedCsvBtn.disabled = true;
        filterTabs.innerHTML = '';
        queueList.innerHTML = '';
        pagerBar.classList.add('hidden');
        return;
      }

      lastAnalysis = res;
      exportCard.classList.remove('hidden');
      queuePanel.classList.remove('hidden');

      if (resetStamps) {
        // Nothing counts as reminded until you copy or open its email, or tick its box.
        stampedRowIndices = new Set();
      }

      const alerts = [];
      if (res.ready.length > 0 && !senderNameEl.value.trim()) {
        alerts.push('<div class="notice notice-warn"><strong>Add your name in Reminder settings</strong> so the drafts below are signed by you, then click "Analyze invoices" again.</div>');
      }
      if (res.warnings.length > 0) {
        const shown = res.warnings.slice(0, 8);
        const extra = res.warnings.length > 8 ? \`<br>...and \${res.warnings.length - 8} more warning(s).\` : '';
        alerts.push(\`<div class="notice notice-info">\${shown.map(w => escHtml(w)).join('<br>')}\${extra}</div>\`);
      }
      alertsBox.innerHTML = alerts.join('');

      agingPanel.classList.remove('hidden');
      agingTotal.textContent = \`Total overdue: \${res.totalOverdueFormatted}\`;
      agingMeta.textContent = \`\${res.totalOverdueCount} unpaid overdue invoice\${res.totalOverdueCount === 1 ? '' : 's'} (\${res.ready.length} ready to remind today, \${res.skipped.length} skipped)\`;
      asOfLabel.textContent = \`As of \${res.todayIso} · Cooldown: \${res.minCooldownDays}d\`;

      if (res.totalsByCurrency.length > 0) {
        bucketRows.innerHTML = res.totalsByCurrency.map(cg => {
          const currTag = res.isMultiCurrency ? \` (\${escHtml(cg.currency)})\` : '';
          return \`
            <div class="bucket-row">
              <div class="bucket-cell">
                <div class="bucket-label">Stage 1 · 1-7d\${currTag}</div>
                <div class="bucket-val">\${escHtml(cg.buckets.b1.formatted)}</div>
                <div class="bucket-sub">\${cg.buckets.b1.count} invoice\${cg.buckets.b1.count === 1 ? '' : 's'}</div>
              </div>
              <div class="bucket-cell">
                <div class="bucket-label">Stage 2 · 8-21d\${currTag}</div>
                <div class="bucket-val">\${escHtml(cg.buckets.b2.formatted)}</div>
                <div class="bucket-sub">\${cg.buckets.b2.count} invoice\${cg.buckets.b2.count === 1 ? '' : 's'}</div>
              </div>
              <div class="bucket-cell">
                <div class="bucket-label">Stage 3 · 22-45d\${currTag}</div>
                <div class="bucket-val">\${escHtml(cg.buckets.b3.formatted)}</div>
                <div class="bucket-sub">\${cg.buckets.b3.count} invoice\${cg.buckets.b3.count === 1 ? '' : 's'}</div>
              </div>
              <div class="bucket-cell">
                <div class="bucket-label">Stage 4 · 46+d\${currTag}</div>
                <div class="bucket-val">\${escHtml(cg.buckets.b4.formatted)}</div>
                <div class="bucket-sub">\${cg.buckets.b4.count} invoice\${cg.buckets.b4.count === 1 ? '' : 's'}</div>
              </div>
            </div>\`;
        }).join('');
      } else {
        bucketRows.innerHTML = '<div style="padding:14px 16px;font-size:13.5px;color:var(--ink-muted);">No unpaid overdue invoices found.</div>';
      }

      copyDigestBtn.disabled = false;
      dlUpdatedCsvBtn.disabled = trackerBlocked(res);
      updateStampInfo();

      const stageCounts = [0, 0, 0, 0];
      for (const r of res.ready) stageCounts[r.stage - 1] += 1;

      const tabs = [
        { id: 'ready', label: 'Ready to remind', count: res.ready.length },
        { id: 'stage1', label: '1-7d', count: stageCounts[0] },
        { id: 'stage2', label: '8-21d', count: stageCounts[1] },
        { id: 'stage3', label: '22-45d', count: stageCounts[2] },
        { id: 'stage4', label: '46+d', count: stageCounts[3] },
        { id: 'skipped', label: 'Skipped', count: res.skipped.length },
      ];
      filterTabs.innerHTML = tabs.map(t =>
        \`<button class="tab \${activeFilter === t.id ? 'active' : ''}" type="button" data-tab="\${t.id}">\${t.label} <span class="tab-num">\${t.count}</span></button>\`
      ).join('');
      filterTabs.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
          if (!lastAnalysis) return;
          activeFilter = btn.dataset.tab;
          visibleLimit = PAGE_SIZE;
          renderAnalysis(lastAnalysis, { resetStamps: false });
        });
      });

      renderQueue(res);
    }

    function runAnalysis() {
      if (activeLoadToken !== null) return;
      activeFilter = 'ready';
      visibleLimit = PAGE_SIZE;
      const res = analyzeInvoices(csvText.value, {
        senderName: senderNameEl.value,
        companyName: companyNameEl.value,
        minDaysBetweenReminders: cooldownDaysEl.value,
        defaultCurrency: defaultCurrencyEl.value,
        lateFeeNote: lateFeeNoteEl.value,
      });
      renderAnalysis(res, { resetStamps: true });
    }

    function loadSample() {
      loadToken += 1;
      activeLoadToken = null;
      analyzeBtn.disabled = false;
      csvText.value = generateSampleInvoicesCsv();
      fileName.textContent = 'Loaded: sample-invoices.csv (dates set relative to today)';
      filterSearch.value = '';
      searchQuery = '';
      updateRowCount();
      runAnalysis();
    }

    analyzeBtn.addEventListener('click', runAnalysis);
    document.getElementById('sampleBtn').addEventListener('click', loadSample);
    document.getElementById('topSampleBtn').addEventListener('click', loadSample);

    document.getElementById('clearBtn').addEventListener('click', () => {
      loadToken += 1;
      activeLoadToken = null;
      analyzeBtn.disabled = false;
      csvText.value = '';
      csvFile.value = '';
      fileName.textContent = 'Drop a .csv onto this editor, paste rows above, or load sample invoices';
      filterSearch.value = '';
      searchQuery = '';
      updateRowCount();
      invalidateAnalysis('');
      resultsEl.classList.add('hidden');
    });

    filterSearch.addEventListener('input', () => {
      searchQuery = filterSearch.value;
      visibleLimit = PAGE_SIZE;
      if (lastAnalysis) renderQueue(lastAnalysis);
    });

    showMoreBtn.addEventListener('click', () => {
      if (!lastAnalysis) return;
      visibleLimit += PAGE_SIZE;
      renderQueue(lastAnalysis);
    });

    copyDigestBtn.addEventListener('click', () => {
      if (!lastAnalysis) return;
      copyText(lastAnalysis.slackDigest, copyDigestBtn, 'Copy Slack / team digest');
    });

    dlUpdatedCsvBtn.addEventListener('click', () => {
      if (!lastAnalysis) return;
      const csv = buildUpdatedTrackerCsv(lastAnalysis, stampedRowIndices, { neutralizeFormula: true });
      if (!csv) return;
      downloadText('updated-invoice-log.csv', csv, 'text/csv;charset=utf-8');
    });

    updateRowCount();
  })();
  </script>
</body>
</html>
`;
}

fs.mkdirSync(path.join(ROOT, 'public'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'public', 'index.html'), renderHtml({ isPro: false }));
console.log('Built public/index.html');

fs.mkdirSync(path.join(ROOT, 'release'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'release', 'overdue-invoice-chaser-pro.html'), renderHtml({ isPro: true }));
console.log('Built release/overdue-invoice-chaser-pro.html');
