/**
 * Overdue-Invoice Chaser & AR Aging Workbench — Core Browser Engine
 * Zero external dependencies. Runs 100% locally in the browser.
 */

const MS_DAY = 86400000;
// Matched after lower-casing and turning _ and - into spaces. Drafts were never sent, and uncollectible /
// written-off invoices are closed in the books, so neither should get a reminder.
const SKIP_STATUSES = new Set([
  'paid', 'paid in full', 'fully paid', 'deposited', 'closed', 'settled',
  'void', 'voided', 'cancelled', 'canceled', 'deleted', 'refunded',
  'paused', 'disputed', 'draft', 'uncollectible', 'written off', 'write off', 'writeoff', 'bad debt',
]);

const HEADER_ALIASES = {
  invoiceId: ['invoice id', 'invoice_id', 'invoiceid', 'invoice #', 'invoice number', 'invoice no', 'invoice no.', 'invoice', 'number', 'num', 'no.', 'doc number', 'id'],
  clientName: ['client name', 'client_name', 'clientname', 'customer name', 'customer full name', 'customer', 'client', 'name'],
  clientEmail: ['client email', 'client_email', 'clientemail', 'customer email', 'email'],
  // What is still owed comes first: exports from QuickBooks, FreshBooks and Stripe carry both the invoice total and
  // the open balance, and a partly paid invoice must be chased for the balance, not the total.
  amount: [
    'amount remaining', 'amount outstanding', 'outstanding balance', 'outstanding', 'open balance', 'balance due',
    'balance', 'amount due', 'due amount', 'amount', 'invoice amount', 'total',
  ],
  currency: ['currency', 'curr', 'currency code'],
  dueDate: ['due date', 'due_date', 'duedate', 'due'],
  status: ['status', 'state', 'payment status'],
  paymentLink: ['payment link', 'payment_link', 'paymentlink', 'pay link', 'invoice url', 'payment url', 'link'],
  reminderCount: ['reminder count', 'reminder_count', 'remindercount', 'reminders sent', 'reminders'],
  lastReminded: ['last reminded', 'last_reminded', 'lastreminded', 'last reminder', 'last reminder date'],
  lastStage: ['last stage', 'last_stage', 'laststage', 'stage'],
  notes: ['notes', 'note', 'memo', 'description', 'context'],
};

function addDaysIso(baseIso, deltaDays) {
  const dt = parseDateUtc(baseIso) || getTodayUtc();
  return new Date(dt.getTime() + deltaDays * MS_DAY).toISOString().slice(0, 10);
}

export function getTodayUtc(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export function generateSampleInvoicesCsv(todayIso = getTodayUtc().toISOString().slice(0, 10)) {
  const rows = [
    ['Invoice ID', 'Client Name', 'Client Email', 'Amount', 'Currency', 'Due Date', 'Status', 'Payment Link', 'Reminder Count', 'Last Reminded', 'Last Stage', 'Notes'],
    ['INV-1041', 'Jordan Lee', 'jordan@acme-example.com', '1250.00', 'USD', addDaysIso(todayIso, -4), 'Unpaid', 'https://pay.example.com/inv-1041', '0', '', '', 'Monthly retainer - November'],
    ['INV-1038', 'Maya Patel', 'maya@brightlabs-example.com', '3400.00', 'USD', addDaysIso(todayIso, -15), 'Unpaid', 'https://pay.example.com/inv-1038', '1', addDaysIso(todayIso, -9), 'Stage 1: Friendly Nudge (1-7d)', 'Website redesign milestone 2'],
    ['INV-1029', 'Chris Brooks', 'chris@harbor-example.com', '5800.00', 'USD', addDaysIso(todayIso, -32), 'Unpaid', 'https://pay.example.com/inv-1029', '2', addDaysIso(todayIso, -12), 'Stage 2: Firm Follow-Up (8-21d)', 'Q3 analytics build'],
    ['INV-1015', 'Dana Kim', 'dana@summit-example.com', '4200.00', 'USD', addDaysIso(todayIso, -56), 'Unpaid', 'https://pay.example.com/inv-1015', '3', addDaysIso(todayIso, -18), 'Stage 3: Past-Due Notice (22-45d)', 'Legacy migration project'],
    ['INV-1044', 'Lukas Meyer', 'lukas@nord-example.de', '2150.50', 'EUR', addDaysIso(todayIso, -11), 'Unpaid', 'https://pay.example.com/inv-1044', '0', '', '', 'EU design sprint balance'],
    ['INV-1042', 'Sam Torres', 'sam@cedar-example.com', '950.00', 'USD', addDaysIso(todayIso, -10), 'Unpaid', 'https://pay.example.com/inv-1042', '1', addDaysIso(todayIso, -2), 'Stage 1: Friendly Nudge (1-7d)', 'Reminded 2 days ago - skipped by 5-day cooldown'],
    ['INV-1039', 'Taylor Wu', 'taylor@pine-example.com', '2100.00', 'USD', addDaysIso(todayIso, -20), 'Paid', 'https://pay.example.com/inv-1039', '0', '', '', 'Already paid - automatically skipped'],
    ['INV-1045', 'Morgan Ray', 'morgan@oak-example.com', '1800.00', 'USD', addDaysIso(todayIso, 14), 'Unpaid', 'https://pay.example.com/inv-1045', '0', '', '', 'Not due yet - automatically skipped'],
  ];
  return toCsv(rows[0], rows.slice(1));
}

/**
 * Strict RFC 4180 CSV parser preserving physical 1-based starting line numbers.
 */
export function parseCsvWithLines(rawText) {
  let text = String(rawText ?? '');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (!text.trim()) return { rows: [], error: null };

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let justClosedQuote = false;
  let line = 1;
  let rowStartLine = 1;
  let fieldStart = true;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
          justClosedQuote = true;
        }
      } else {
        if (ch === '\r') {
          if (text[i + 1] === '\n') i += 1;
          line += 1;
          field += '\n';
        } else if (ch === '\n') {
          line += 1;
          field += '\n';
        } else {
          field += ch;
        }
      }
      continue;
    }

    if (justClosedQuote) {
      if (ch === ',') {
        row.push(field);
        field = '';
        fieldStart = true;
        justClosedQuote = false;
        continue;
      }
      if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') i += 1;
        row.push(field);
        if (row.some(c => c.trim() !== '')) rows.push({ lineNumber: rowStartLine, cells: row });
        row = [];
        field = '';
        fieldStart = true;
        justClosedQuote = false;
        line += 1;
        rowStartLine = line;
        continue;
      }
      if (ch === ' ' || ch === '\t') continue;
      return {
        rows: [],
        error: `Unexpected character after closing quote on line ${line}. Escape interior quotes as "" inside quoted fields.`,
      };
    }

    if ((fieldStart || (field.length > 0 && /^[ \t]+$/.test(field))) && ch === '"') {
      inQuotes = true;
      field = '';
      fieldStart = false;
      continue;
    }

    if (ch === ',') {
      row.push(field);
      field = '';
      fieldStart = true;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some(c => c.trim() !== '')) rows.push({ lineNumber: rowStartLine, cells: row });
      row = [];
      field = '';
      fieldStart = true;
      line += 1;
      rowStartLine = line;
      continue;
    }

    field += ch;
    fieldStart = false;
  }

  if (inQuotes) {
    return {
      rows: [],
      error: `Unclosed quoted field starting at or before line ${rowStartLine}.`,
    };
  }

  row.push(field);
  if (row.some(c => c.trim() !== '')) rows.push({ lineNumber: rowStartLine, cells: row });
  return { rows, error: null };
}

export function csvEscape(value, { neutralizeFormula = false } = {}) {
  let s = String(value ?? '');
  if (neutralizeFormula && /^[\s\u0000-\u001f]*[=+\-@]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function toCsv(headers, rows, options = {}) {
  const lines = [headers.map(h => csvEscape(h, options)).join(',')];
  for (const r of rows) {
    lines.push(r.map(v => csvEscape(v, options)).join(','));
  }
  return lines.join('\n') + '\n';
}

function makeValidUtcDate(y, m, d) {
  if (y < 1970 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

const MONTH_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const NUMERIC_DATE_RE = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/;

/**
 * Work out whether a file's dd/mm/yyyy-style dates are month-first (US) or day-first.
 * A value like 25/11/2026 proves day-first; 11/25/2026 proves month-first. When no value
 * settles it, dates are read month-first and `ambiguous` lists an example so the caller can warn.
 */
export function detectNumericDateOrder(values) {
  let dayFirstExample = null;
  let monthFirstExample = null;
  let ambiguousExample = null;
  for (const raw of values) {
    const m = String(raw ?? '').replace(/\u00a0/g, ' ').trim().match(NUMERIC_DATE_RE);
    if (!m) continue;
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > 12 && b <= 12) dayFirstExample ??= m[0];
    else if (b > 12 && a <= 12) monthFirstExample ??= m[0];
    else if (a <= 12 && b <= 12 && a !== b) ambiguousExample ??= m[0];
  }
  if (dayFirstExample && monthFirstExample) {
    return { dayFirst: false, conflict: [dayFirstExample, monthFirstExample], ambiguous: null };
  }
  if (dayFirstExample) return { dayFirst: true, conflict: null, ambiguous: null };
  if (monthFirstExample) return { dayFirst: false, conflict: null, ambiguous: null };
  return { dayFirst: false, conflict: null, ambiguous: ambiguousExample };
}

export function parseDateUtc(raw, { dayFirst = false } = {}) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 25569 && raw <= 73050) {
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(raw) * MS_DAY);
  }
  const s = String(raw).replace(/\u00a0/g, ' ').trim();
  if (!s) return null;
  if (/^\d{5}(?:\.\d+)?$/.test(s)) {
    const serial = Number(s);
    if (serial >= 25569 && serial <= 73050) {
      return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * MS_DAY);
    }
  }
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (iso) return makeValidUtcDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));

  const us = s.match(NUMERIC_DATE_RE);
  if (us) {
    return dayFirst
      ? makeValidUtcDate(Number(us[3]), Number(us[2]), Number(us[1]))
      : makeValidUtcDate(Number(us[3]), Number(us[1]), Number(us[2]));
  }

  // Strict UTC textual dates: "Nov 19, 2026" or "19 Nov 2026" (no local-TZ Date() fallback)
  const monFirst = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (monFirst) {
    const m = MONTH_MAP[monFirst[1].toLowerCase()];
    if (m) return makeValidUtcDate(Number(monFirst[3]), m, Number(monFirst[2]));
  }
  const dayMon = s.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})$/);
  if (dayMon) {
    const m = MONTH_MAP[dayMon[2].toLowerCase()];
    if (m) return makeValidUtcDate(Number(dayMon[3]), m, Number(dayMon[1]));
  }
  return null;
}

export function parseAmountCents(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw * 100) : NaN;
  }
  let s = String(raw ?? '').replace(/\u00a0/g, ' ').trim();
  if (!s) return NaN;

  // Detect accounting negative parentheses with optional leading/trailing currency symbols or ISO codes
  // e.g. "(500.00)", "$(1,250.00)", "($1,250.00)", "USD (500.00)", "(EUR 500,00)"
  let isNeg = false;
  const parenWrap = s.match(/^(?:(?:[A-Z]{3}|[€£$¥₹])\s*)?\(([^()]+)\)(?:\s*(?:[A-Z]{3}|[€£$¥₹]|CR))?$/i);
  if (parenWrap) {
    isNeg = true;
    s = parenWrap[1].trim();
  }

  // Optional leading sign, optional currency symbol, dotted abbreviation (Rs., Fr., kr.), or 3-letter ISO code
  if (s.startsWith('-')) {
    isNeg = true;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }
  s = s.replace(/^(?:(?:Rs|Fr|SFr|kr|zł)\.\s*|[€£$¥₹]\s*)/i, '');
  s = s.replace(/^[A-Z]{3}\s+/, '');
  s = s.replace(/(?:\s+(?:Rs|Fr|SFr|kr|zł)\.?|\s*[€£$¥₹])$/i, '');
  s = s.replace(/\s+(?:[A-Z]{3}|CR)$/, '');
  if (s.startsWith('-')) {
    isNeg = true;
    s = s.slice(1).trim();
  }
  s = s.replace(/\s+/g, '');
  if (!s) return NaN;

  let normalized = null;
  if (/^\d{1,3}(?:\.\d{3})+,\d{1,4}$/.test(s) || /^\d+,\d{1,2}$/.test(s)) {
    // European decimal format: 1.250,50, 1.250,500, or 250,50
    normalized = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(?:\.\d{3}){2,}$/.test(s)) {
    // Unambiguous European integer thousands: 1.250.000
    normalized = s.replace(/\./g, '');
  } else if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,4})?$/.test(s)) {
    // US thousands format: 1,250.50 or 1,250
    normalized = s.replace(/,/g, '');
  } else if (/^\d+(?:\.\d{1,4})?$/.test(s)) {
    // Plain number: 1250, 1250.50, 0.01
    normalized = s;
  } else {
    return NaN;
  }

  const n = Number(normalized);
  if (!Number.isFinite(n)) return NaN;
  return Math.round((isNeg ? -n : n) * 100);
}

export function fmtMoneyFromCents(cents, currency = 'USD') {
  const amt = (Number(cents) || 0) / 100;
  const code = String(currency || 'USD').trim().toUpperCase() || 'USD';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(amt);
  } catch {
    return `${code} ${amt.toFixed(2)}`;
  }
}

export function pickStage(daysOverdue) {
  if (!Number.isFinite(daysOverdue) || daysOverdue <= 0) return null;
  if (daysOverdue <= 7) {
    return {
      stage: 1,
      shortLabel: 'Stage 1 (1-7d)',
      label: 'Stage 1: Friendly Nudge (1-7d)',
      tone: 'Friendly check-in',
    };
  }
  if (daysOverdue <= 21) {
    return {
      stage: 2,
      shortLabel: 'Stage 2 (8-21d)',
      label: 'Stage 2: Firm Follow-Up (8-21d)',
      tone: 'Direct payment date request',
    };
  }
  if (daysOverdue <= 45) {
    return {
      stage: 3,
      shortLabel: 'Stage 3 (22-45d)',
      label: 'Stage 3: Past-Due Notice (22-45d)',
      tone: 'Formal past-due notice',
    };
  }
  return {
    stage: 4,
    shortLabel: 'Stage 4 (46+d)',
    label: 'Stage 4: Final Notice (46+d)',
    tone: 'Final notice before escalation',
  };
}

export function sanitizePaymentLink(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^https?:\/\/[^\s<>"']+$/i.test(s)) return s;
  return '';
}

export function isValidEmail(raw) {
  const s = String(raw ?? '').trim();
  const parts = s.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain || local.length > 64 || domain.length > 253) return false;
  if (!/^[a-zA-Z0-9.!#$%'*+\/_-]+$/.test(local) || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return false;
  }
  if (!/^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(domain)) return false;
  return true;
}

export function buildReminderEmail(item, { senderName, companyName, lateFeeNote }) {
  const safePayLink = sanitizePaymentLink(item.paymentLink);
  const payLine = safePayLink ? `\n\nYou can pay this invoice directly here:\n${safePayLink}` : '';
  const feeText = String(lateFeeNote || '').trim();
  const feeLine = item.stage >= 3 && feeText ? `\n\nPlease note: ${feeText}` : '';
  const notesLine = item.notes ? `\nReference: ${item.notes}` : '';
  const signOff = closing => [`${closing},`, String(senderName || '').trim(), String(companyName || '').trim()].filter(Boolean).join('\n');

  if (item.stage === 1) {
    return {
      subject: `Friendly reminder: Invoice ${item.invoiceId} (${item.amountFormatted})`,
      body: `Hi ${item.clientName},\n\nHope your week is going well! Just a quick reminder that Invoice ${item.invoiceId} for ${item.amountFormatted} (due ${item.dueDate}) is now ${item.daysOverdue} day${item.daysOverdue === 1 ? '' : 's'} past due.${notesLine}${payLine}\n\nIf you have already sent payment, please ignore this note. Otherwise, let me know if you need another copy of the invoice.\n\n${signOff('Best')}`,
    };
  }
  if (item.stage === 2) {
    return {
      subject: `Follow-up: Invoice ${item.invoiceId} is ${item.daysOverdue} days past due`,
      body: `Hi ${item.clientName},\n\nFollowing up on Invoice ${item.invoiceId} for ${item.amountFormatted}, which was due on ${item.dueDate} (${item.daysOverdue} days ago).${notesLine}${payLine}\n\nCould you please confirm when we can expect payment, or let us know if anything is holding up approval on your end?\n\n${signOff('Thanks')}`,
    };
  }
  if (item.stage === 3) {
    return {
      subject: `Past-due notice: Invoice ${item.invoiceId} (${item.daysOverdue} days overdue)`,
      body: `Hi ${item.clientName},\n\nOur records show Invoice ${item.invoiceId} for ${item.amountFormatted} (original due date: ${item.dueDate}) remains unpaid at ${item.daysOverdue} days past due.${notesLine}${payLine}${feeLine}\n\nPlease arrange payment this week or reply with a confirmed payment date so we can keep your account in good standing.\n\n${signOff('Regards')}`,
    };
  }
  return {
    subject: `FINAL NOTICE: Overdue Invoice ${item.invoiceId} (${item.amountFormatted})`,
    body: `Hi ${item.clientName},\n\nThis is a final reminder regarding Invoice ${item.invoiceId} for ${item.amountFormatted}, originally due on ${item.dueDate} (${item.daysOverdue} days overdue).${notesLine}${payLine}${feeLine}\n\nPlease submit payment within 5 business days or reply right away to resolve this balance before we escalate the account internally.\n\n${signOff('Regards')}`,
  };
}

export function buildMailtoHref(email, subject, body) {
  const cleanEmail = String(email || '').trim();
  if (!isValidEmail(cleanEmail)) return '';
  const [local, domain] = cleanEmail.split('@');
  const q = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return `mailto:${encodeURIComponent(local)}@${domain}?${q}`;
}

function mapHeaders(headerCells) {
  const normalized = headerCells.map(h => String(h ?? '').replace(/\u00a0/g, ' ').trim().toLowerCase());
  const indices = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const alias of aliases) {
      const idx = normalized.indexOf(alias);
      if (idx !== -1) {
        indices[key] = idx;
        break;
      }
    }
  }
  return indices;
}

function emptyResult() {
  return {
    parseErrors: [],
    warnings: [],
    headers: [],
    rawRows: [],
    ready: [],
    skipped: [],
    totalsByCurrency: [],
    totalOverdueCount: 0,
    totalOverdueFormatted: '$0.00',
    isMultiCurrency: false,
    slackDigest: '',
    overflowLines: [],
  };
}

/**
 * Analyze an Accounts Receivable CSV and produce multi-currency aging totals,
 * 4-stage tone-escalating reminders, cooldown/status skips, and a Slack AR digest.
 */
export function analyzeInvoices(csvText, options = {}) {
  // No placeholder identity: an unset name must never sign a real client email as someone else.
  const senderName = String(options.senderName ?? '').trim();
  const companyName = String(options.companyName ?? '').trim();
  const defaultCurrency = String(options.defaultCurrency ?? 'USD').trim().toUpperCase() || 'USD';
  const lateFeeNote = String(options.lateFeeNote ?? '').trim();

  const rawCooldownVal = options.minDaysBetweenReminders;
  const hasCooldownInput =
    typeof rawCooldownVal !== 'boolean' &&
    rawCooldownVal !== undefined &&
    rawCooldownVal !== null &&
    String(rawCooldownVal).trim() !== '';
  const rawCooldown = hasCooldownInput ? Number(rawCooldownVal) : NaN;
  const minCooldownDays = Number.isFinite(rawCooldown) && rawCooldown >= 0 ? Math.floor(rawCooldown) : 5;

  const todayUtc = options.asOfDate ? (parseDateUtc(options.asOfDate) || getTodayUtc()) : getTodayUtc();
  const todayIso = todayUtc.toISOString().slice(0, 10);

  const parsed = parseCsvWithLines(csvText);
  if (parsed.error) {
    return {
      parseErrors: [parsed.error],
      warnings: [],
      headers: [],
      rawRows: [],
      todayIso,
      minCooldownDays,
      ready: [],
      skipped: [],
      totalsByCurrency: [],
      totalOverdueCount: 0,
      totalOverdueFormatted: '$0.00',
      isMultiCurrency: false,
      slackDigest: '',
    };
  }

  if (parsed.rows.length === 0) {
    return {
      parseErrors: ['Paste or upload an invoice CSV first (or click "Load sample invoices").'],
      warnings: [],
      headers: [],
      rawRows: [],
      todayIso,
      minCooldownDays,
      ready: [],
      skipped: [],
      totalsByCurrency: [],
      totalOverdueCount: 0,
      totalOverdueFormatted: '$0.00',
      isMultiCurrency: false,
      slackDigest: '',
    };
  }

  const headers = parsed.rows[0].cells.map(h => String(h ?? '').trim());
  const col = mapHeaders(headers);
  const parseErrors = [];
  if (col.invoiceId === undefined) parseErrors.push('Missing required column: "Invoice ID".');
  if (col.amount === undefined) parseErrors.push('Missing required column: "Amount".');
  if (col.dueDate === undefined) parseErrors.push('Missing required column: "Due Date".');

  if (parseErrors.length > 0) {
    return {
      parseErrors,
      warnings: [],
      headers,
      rawRows: [],
      todayIso,
      minCooldownDays,
      ready: [],
      skipped: [],
      totalsByCurrency: [],
      totalOverdueCount: 0,
      totalOverdueFormatted: '$0.00',
      isMultiCurrency: false,
      slackDigest: '',
    };
  }

  const dataRows = parsed.rows.slice(1);
  const warnings = [];
  const amountLike = headers.filter(h => HEADER_ALIASES.amount.includes(h.replace(/\u00a0/g, ' ').trim().toLowerCase()));
  if (amountLike.length > 1) {
    warnings.push(`Using "${headers[col.amount]}" as the amount owed (also found ${amountLike.filter(h => h !== headers[col.amount]).map(h => `"${h}"`).join(', ')}).`);
  }
  const byCurrency = {};

  // Reads a cell, undoing this tool's own spreadsheet-formula guard ('-, '=, '+, '@) so an exported
  // tracker can be fed straight back in next week without values like '-100 turning invalid.
  const cellOf = (cells, key) => {
    if (col[key] === undefined) return '';
    return String(cells[col[key]] ?? '').trim().replace(/^'(?=[\s\u0000-\u001f]*[=+\-@])/, '');
  };

  // dd/mm/yyyy vs mm/dd/yyyy is decided once per file, from the values that settle it.
  const dateOrder = detectNumericDateOrder(dataRows.flatMap(r => [cellOf(r.cells, 'dueDate'), cellOf(r.cells, 'lastReminded')]));
  if (dateOrder.conflict) {
    return {
      ...emptyResult(),
      todayIso,
      minCooldownDays,
      parseErrors: [`Dates use both day/month (${dateOrder.conflict[0]}) and month/day (${dateOrder.conflict[1]}) order. Use one order, or YYYY-MM-DD, for every date.`],
      headers,
    };
  }
  if (dateOrder.ambiguous) {
    warnings.push(`Dates like ${dateOrder.ambiguous} are read as month/day (US). If your dates are day/month, switch them to YYYY-MM-DD before sending reminders.`);
  }
  const dateOpts = { dayFirst: dateOrder.dayFirst };

  // A row with more non-empty values than the header usually means an unquoted comma shifted its columns,
  // which can put the wrong number in Amount. Such rows are never reminded or counted.
  const overflowLines = [];
  for (const { lineNumber, cells } of dataRows) {
    if (cells.length > headers.length && cells.slice(headers.length).some(c => String(c).trim() !== '')) {
      overflowLines.push(lineNumber);
    }
  }
  const overflowSet = new Set(overflowLines);
  if (overflowLines.length) {
    warnings.push(`Line${overflowLines.length === 1 ? '' : 's'} ${overflowLines.slice(0, 10).join(', ')}${overflowLines.length > 10 ? ', ...' : ''}: more values than column headers, so the columns may be shifted. Put double quotes around values that contain commas (like "Acme, Inc." or "1,250.00"). These rows were skipped, and the updated tracker download stays off until they are fixed.`);
  }

  // Pre-scan case-insensitive Invoice IDs so duplicate rows never double-count AR totals or double-email clients
  const idCounts = new Map();
  for (let i = 0; i < dataRows.length; i++) {
    const rawId = col.invoiceId !== undefined ? String(dataRows[i].cells[col.invoiceId] ?? '').trim() : '';
    if (!rawId) continue;
    const key = rawId.toLowerCase();
    idCounts.set(key, (idCounts.get(key) || 0) + 1);
  }
  const duplicateIdKeys = new Set([...idCounts.entries()].filter(([, cnt]) => cnt > 1).map(([k]) => k));
  const warnedDupKeys = new Set();

  const makeEmptyBuckets = () => ({
    b1: { count: 0, cents: 0 },
    b2: { count: 0, cents: 0 },
    b3: { count: 0, cents: 0 },
    b4: { count: 0, cents: 0 },
  });
  const ensureCurr = code => {
    if (!byCurrency[code]) {
      byCurrency[code] = { currency: code, totalCount: 0, totalCents: 0, buckets: makeEmptyBuckets() };
    }
    return byCurrency[code];
  };

  let totalOverdueCount = 0;
  const ready = [];
  const skipped = [];

  for (let i = 0; i < dataRows.length; i++) {
    const { lineNumber, cells } = dataRows[i];
    const get = key => cellOf(cells, key);

    const invoiceId = get('invoiceId');
    const clientName = get('clientName') || 'there';
    const clientEmail = get('clientEmail');
    const statusRaw = get('status') || 'Unpaid';
    const statusLower = statusRaw.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    const rawAmount = get('amount');
    const amountCents = parseAmountCents(rawAmount);
    const currency = (get('currency') || defaultCurrency).toUpperCase() || defaultCurrency;
    const dueUtc = parseDateUtc(get('dueDate'), dateOpts);
    const paymentLinkRaw = get('paymentLink');
    const paymentLink = sanitizePaymentLink(paymentLinkRaw);
    const notes = get('notes');
    const rawRemCount = Number(get('reminderCount'));
    const reminderCount = Number.isFinite(rawRemCount) && rawRemCount > 0 ? Math.floor(rawRemCount) : 0;
    const lastRemindedRaw = get('lastReminded');
    const lastRemindedUtc = parseDateUtc(lastRemindedRaw, dateOpts);

    if (!invoiceId) {
      warnings.push(`Line ${lineNumber}: skipped row with blank Invoice ID.`);
      skipped.push({ rowIndex: i, lineNumber, invoiceId: `(line ${lineNumber})`, clientName, clientEmail, amountFormatted: rawAmount || '-', currency, dueDate: get('dueDate'), status: statusRaw, reasonKind: 'invalid', reason: 'Missing Invoice ID' });
      continue;
    }

    const amountFormatted = Number.isFinite(amountCents) ? fmtMoneyFromCents(amountCents, currency) : (rawAmount || '-');
    const dueDateIso = dueUtc ? dueUtc.toISOString().slice(0, 10) : get('dueDate');

    if (overflowSet.has(lineNumber)) {
      skipped.push({ rowIndex: i, lineNumber, invoiceId, clientName, clientEmail, amountFormatted: rawAmount || '-', currency, dueDate: get('dueDate'), status: statusRaw, reasonKind: 'invalid', reason: `More values than column headers on line ${lineNumber}; quote values that contain commas` });
      continue;
    }

    const idKey = invoiceId.toLowerCase();
    if (duplicateIdKeys.has(idKey)) {
      if (!warnedDupKeys.has(idKey)) {
        warnedDupKeys.add(idKey);
        warnings.push(`Duplicate Invoice ID "${invoiceId}" appears ${idCounts.get(idKey)} times — skipped from AR totals and reminders until deduplicated.`);
      }
      skipped.push({ rowIndex: i, lineNumber, invoiceId, clientName, clientEmail, amountFormatted, currency, dueDate: dueDateIso, status: statusRaw, reasonKind: 'duplicate', reason: 'Duplicate Invoice ID — deduplicate rows before reminding' });
      continue;
    }

    if (paymentLinkRaw && !paymentLink) {
      warnings.push(`Line ${lineNumber} (${invoiceId}): ignored non-HTTP payment link.`);
    }

    if (SKIP_STATUSES.has(statusLower)) {
      skipped.push({ rowIndex: i, lineNumber, invoiceId, clientName, clientEmail, amountFormatted, currency, dueDate: dueDateIso, status: statusRaw, reasonKind: 'status', reason: `Status is "${statusRaw}"` });
      continue;
    }

    if (!dueUtc) {
      warnings.push(`Line ${lineNumber} (${invoiceId}): invalid Due Date "${get('dueDate')}".`);
      skipped.push({ rowIndex: i, lineNumber, invoiceId, clientName, clientEmail, amountFormatted, currency, dueDate: dueDateIso, status: statusRaw, reasonKind: 'invalid', reason: 'Invalid Due Date' });
      continue;
    }

    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      warnings.push(`Line ${lineNumber} (${invoiceId}): invalid or non-positive Amount "${rawAmount}".`);
      skipped.push({ rowIndex: i, lineNumber, invoiceId, clientName, clientEmail, amountFormatted, currency, dueDate: dueDateIso, status: statusRaw, reasonKind: 'invalid', reason: 'Amount must be > 0' });
      continue;
    }

    const daysOverdue = Math.floor((todayUtc - dueUtc) / MS_DAY);
    if (daysOverdue <= 0) {
      const daysUntil = Math.abs(daysOverdue);
      skipped.push({
        rowIndex: i,
        lineNumber,
        invoiceId,
        clientName,
        clientEmail,
        amountFormatted,
        currency,
        dueDate: dueDateIso,
        status: statusRaw,
        reasonKind: 'not_due',
        reason: daysUntil === 0 ? 'Due today (not overdue yet)' : `Due in ${daysUntil} day${daysUntil === 1 ? '' : 's'}`,
      });
      continue;
    }

    // Valid unpaid overdue invoice -> count into AR Aging totals
    const st = pickStage(daysOverdue);
    const currGroup = ensureCurr(currency);
    totalOverdueCount += 1;
    currGroup.totalCount += 1;
    currGroup.totalCents += amountCents;
    const bKey = `b${st.stage}`;
    currGroup.buckets[bKey].count += 1;
    currGroup.buckets[bKey].cents += amountCents;

    if (lastRemindedRaw && !lastRemindedUtc) {
      warnings.push(`Line ${lineNumber} (${invoiceId}): invalid Last Reminded date "${lastRemindedRaw}" — skipped to avoid bypassing cooldown.`);
      skipped.push({
        rowIndex: i,
        lineNumber,
        invoiceId,
        clientName,
        clientEmail,
        amountFormatted,
        currency,
        dueDate: dueDateIso,
        daysOverdue,
        stage: st.stage,
        stageLabel: st.label,
        status: statusRaw,
        reasonKind: 'cooldown',
        reason: `Invalid Last Reminded date ("${lastRemindedRaw}") — fix date to enforce cooldown`,
      });
      continue;
    }

    const daysSinceReminded = lastRemindedUtc ? Math.floor((todayUtc - lastRemindedUtc) / MS_DAY) : null;
    if (daysSinceReminded !== null && daysSinceReminded < 0) {
      const lastRemIso = lastRemindedUtc.toISOString().slice(0, 10);
      warnings.push(`Line ${lineNumber} (${invoiceId}): Last Reminded date (${lastRemIso}) is in the future.`);
      if (minCooldownDays > 0) {
        skipped.push({
          rowIndex: i,
          lineNumber,
          invoiceId,
          clientName,
          clientEmail,
          amountFormatted,
          currency,
          dueDate: dueDateIso,
          daysOverdue,
          stage: st.stage,
          stageLabel: st.label,
          status: statusRaw,
          reasonKind: 'cooldown',
          reason: `Last Reminded date (${lastRemIso}) is in the future`,
        });
        continue;
      }
    } else if (daysSinceReminded !== null && daysSinceReminded < minCooldownDays) {
      const waitDays = minCooldownDays - daysSinceReminded;
      skipped.push({
        rowIndex: i,
        lineNumber,
        invoiceId,
        clientName,
        clientEmail,
        amountFormatted,
        currency,
        dueDate: dueDateIso,
        daysOverdue,
        stage: st.stage,
        stageLabel: st.label,
        status: statusRaw,
        reasonKind: 'cooldown',
        reason: `Cooldown active (reminded ${daysSinceReminded}d ago; ${waitDays}d left)`,
      });
      continue;
    }

    const validEmail = isValidEmail(clientEmail);
    if (!validEmail) {
      skipped.push({
        rowIndex: i,
        lineNumber,
        invoiceId,
        clientName,
        clientEmail,
        amountFormatted,
        currency,
        dueDate: dueDateIso,
        daysOverdue,
        stage: st.stage,
        stageLabel: st.label,
        status: statusRaw,
        reasonKind: 'email',
        reason: 'Missing or invalid Client Email',
      });
      continue;
    }

    const item = {
      rowIndex: i,
      lineNumber,
      invoiceId,
      clientName,
      clientEmail,
      amountCents,
      currency,
      amountFormatted,
      dueDate: dueDateIso,
      daysOverdue,
      paymentLink,
      notes,
      reminderCount,
      nextReminderCount: reminderCount + 1,
      lastReminded: lastRemindedUtc ? lastRemindedUtc.toISOString().slice(0, 10) : '',
      stage: st.stage,
      shortStageLabel: st.shortLabel,
      stageLabel: st.label,
      stageTone: st.tone,
      todayIso,
    };
    const email = buildReminderEmail(item, { senderName, companyName, lateFeeNote });
    item.emailSubject = email.subject;
    item.emailBody = email.body;
    item.mailtoHref = buildMailtoHref(clientEmail, email.subject, email.body);
    ready.push(item);
  }

  // Sort oldest / highest-amount first
  ready.sort((a, b) => (b.daysOverdue - a.daysOverdue) || (b.amountCents - a.amountCents));

  const totalsByCurrency = Object.keys(byCurrency)
    .sort()
    .map(code => {
      const g = byCurrency[code];
      return {
        currency: code,
        totalCount: g.totalCount,
        totalCents: g.totalCents,
        totalFormatted: fmtMoneyFromCents(g.totalCents, code),
        buckets: {
          b1: { count: g.buckets.b1.count, cents: g.buckets.b1.cents, formatted: fmtMoneyFromCents(g.buckets.b1.cents, code) },
          b2: { count: g.buckets.b2.count, cents: g.buckets.b2.cents, formatted: fmtMoneyFromCents(g.buckets.b2.cents, code) },
          b3: { count: g.buckets.b3.count, cents: g.buckets.b3.cents, formatted: fmtMoneyFromCents(g.buckets.b3.cents, code) },
          b4: { count: g.buckets.b4.count, cents: g.buckets.b4.cents, formatted: fmtMoneyFromCents(g.buckets.b4.cents, code) },
        },
      };
    });

  const isMultiCurrency = totalsByCurrency.length > 1;
  const totalOverdueFormatted = totalsByCurrency.length
    ? totalsByCurrency.map(c => (isMultiCurrency ? `${c.currency}: ${c.totalFormatted}` : c.totalFormatted)).join(' | ')
    : fmtMoneyFromCents(0, defaultCurrency);

  // Build Slack / team AR Aging summary
  const digestLines = [];
  if (totalOverdueCount > 0) {
    digestLines.push(`AR Overdue Digest (${todayIso})`);
    digestLines.push(`Total overdue: ${totalOverdueFormatted} across ${totalOverdueCount} unpaid invoice${totalOverdueCount === 1 ? '' : 's'}`);
    for (const cg of totalsByCurrency) {
      const prefix = isMultiCurrency ? `${cg.currency} — ` : '';
      digestLines.push(
        `- ${prefix}1-7d: ${cg.buckets.b1.count} (${cg.buckets.b1.formatted}) | 8-21d: ${cg.buckets.b2.count} (${cg.buckets.b2.formatted}) | 22-45d: ${cg.buckets.b3.count} (${cg.buckets.b3.formatted}) | 46+d: ${cg.buckets.b4.count} (${cg.buckets.b4.formatted})`
      );
    }
    digestLines.push('');
    if (ready.length === 0) {
      digestLines.push('Ready to remind today (0): All overdue invoices are within the cooldown window or missing a valid client email.');
    } else {
      digestLines.push(`Ready to remind today (${ready.length}):`);
      for (const item of ready.slice(0, 25)) {
        const flag = item.stage === 4 ? '[FINAL] ' : '';
        digestLines.push(`- ${flag}${item.clientName} — Invoice ${item.invoiceId} | ${item.amountFormatted} (${item.daysOverdue}d overdue, ${item.stageLabel})`);
      }
      if (ready.length > 25) digestLines.push(`...and ${ready.length - 25} more.`);
    }
  } else {
    digestLines.push(`AR Overdue Digest (${todayIso}): 0 unpaid overdue invoices.`);
  }

  return {
    parseErrors: [],
    warnings,
    headers,
    headerIndices: col,
    rawRows: dataRows.map(r => r.cells),
    todayIso,
    minCooldownDays,
    ready,
    skipped,
    totalsByCurrency,
    totalOverdueCount,
    totalOverdueFormatted,
    isMultiCurrency,
    slackDigest: digestLines.join('\n'),
    overflowLines,
  };
}

/**
 * Produce an updated tracker CSV stamping Reminder Count, Last Reminded, and Last Stage
 * for every rowIndex included in stampedRowIndices (defaults to all ready rows).
 * Uses CWE-1236 formula neutralization by default for spreadsheet safety.
 */
export function buildUpdatedTrackerCsv(analysis, stampedRowIndices = null, { neutralizeFormula = true } = {}) {
  if (!analysis || analysis.parseErrors.length > 0 || !analysis.headers.length) return null;
  // Rows with shifted columns can't be written back without dropping or misplacing values.
  if (analysis.overflowLines && analysis.overflowLines.length > 0) return null;

  const origHeaderLen = analysis.headers.length;
  const headers = [...analysis.headers];
  const col = { ...analysis.headerIndices };

  const ensureColumn = (key, title) => {
    if (col[key] === undefined) {
      col[key] = headers.length;
      headers.push(title);
    }
  };
  ensureColumn('reminderCount', 'Reminder Count');
  ensureColumn('lastReminded', 'Last Reminded');
  ensureColumn('lastStage', 'Last Stage');

  const readyByIndex = new Map(analysis.ready.map(item => [item.rowIndex, item]));
  const stampSet = stampedRowIndices ? new Set(stampedRowIndices) : new Set(readyByIndex.keys());

  const outRows = analysis.rawRows.map((cells, idx) => {
    // Only preserve original row cells up to origHeaderLen so extra cells on ragged rows never leak into appended tracking columns
    const row = Array.from({ length: headers.length }, (_, cIdx) => (cIdx < origHeaderLen ? (cells[cIdx] ?? '') : ''));
    if (stampSet.has(idx) && readyByIndex.has(idx)) {
      const item = readyByIndex.get(idx);
      row[col.reminderCount] = String(item.nextReminderCount);
      row[col.lastReminded] = item.todayIso;
      row[col.lastStage] = item.stageLabel;
    }
    return row;
  });

  return toCsv(headers, outRows, { neutralizeFormula });
}
