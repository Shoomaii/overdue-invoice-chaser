import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  analyzeInvoices,
  buildUpdatedTrackerCsv,
  generateSampleInvoicesCsv,
  parseAmountCents,
  parseDateUtc,
  sanitizePaymentLink,
} from '../src/chaser.mjs';

test('Sample dataset relative to asOfDate classifies all 4 stages, multi-currency buckets, cooldown, paid, and not-due rows', () => {
  const csv = generateSampleInvoicesCsv('2026-11-27');
  const res = analyzeInvoices(csv, { asOfDate: '2026-11-27', minDaysBetweenReminders: 5 });

  assert.deepEqual(res.parseErrors, []);
  assert.equal(res.isMultiCurrency, true);
  // 5 USD overdue (INV-1041, 1038, 1029, 1015, 1042) + 1 EUR overdue (INV-1044) = 6 total overdue
  assert.equal(res.totalOverdueCount, 6);
  // INV-1042 is within 5-day cooldown (reminded 2d ago) -> 5 ready to remind, 3 skipped (cooldown, paid, not due)
  assert.equal(res.ready.length, 5);
  assert.equal(res.skipped.length, 3);
  assert.equal(res.ready[0].invoiceId, 'INV-1015'); // sorted oldest first (56d)
  assert.equal(res.ready[0].stage, 4);
  assert.ok(res.ready[0].emailSubject.startsWith('FINAL NOTICE'));
  assert.ok(res.ready[0].mailtoHref.startsWith('mailto:dana@summit-example.com?'));

  // Exact per-currency integer-cent totals (USD: 1250 + 3400 + 5800 + 4200 + 950 = 15600; EUR: 2150.50)
  const eur = res.totalsByCurrency.find(c => c.currency === 'EUR');
  const usd = res.totalsByCurrency.find(c => c.currency === 'USD');
  assert.equal(eur.totalCents, 215050);
  assert.equal(usd.totalCents, 1560000);
  assert.ok(res.slackDigest.includes('EUR:'));
  assert.ok(res.slackDigest.includes('USD:'));
});

test('Explicit 0 cooldown allows reminding recently-reminded invoices while empty/boolean defaults to 5', () => {
  const csv = generateSampleInvoicesCsv('2026-11-27');
  const zeroCd = analyzeInvoices(csv, { asOfDate: '2026-11-27', minDaysBetweenReminders: '0' });
  assert.equal(zeroCd.minCooldownDays, 0);
  assert.equal(zeroCd.ready.length, 6);

  const blankCd = analyzeInvoices(csv, { asOfDate: '2026-11-27', minDaysBetweenReminders: '' });
  assert.equal(blankCd.minCooldownDays, 5);
  assert.equal(blankCd.ready.length, 5);

  const boolCd = analyzeInvoices(csv, { asOfDate: '2026-11-27', minDaysBetweenReminders: false });
  assert.equal(boolCd.minCooldownDays, 5);
  assert.equal(boolCd.ready.length, 5);
});

test('Dirty CSV corpus: BOM, CRLF, Excel serial dates, European amounts, impossible calendar dates, XSS payment links, and RFC 4180 quote errors', () => {
  assert.equal(parseDateUtc(46336).toISOString().slice(0, 10), '2026-11-10');
  assert.equal(parseDateUtc('2026-02-30'), null);
  assert.equal(parseDateUtc('11/15/2026').toISOString().slice(0, 10), '2026-11-15');
  assert.equal(parseAmountCents('1.250,50'), 125050);
  assert.equal(parseAmountCents('$2,400.75'), 240075);
  assert.equal(parseAmountCents('(500.00)'), -50000);
  assert.equal(sanitizePaymentLink('javascript:alert(1)'), '');
  assert.equal(sanitizePaymentLink('https://pay.example.com/1'), 'https://pay.example.com/1');

  const dirtyCsv = [
    '\uFEFFInvoice ID,Client Name,Client Email,Amount,Currency,Due Date,Status,Payment Link,Notes',
    'INV-1,"=CMD|\' /C calc\'!A0",a@example.com,"1.250,50",EUR,46336,Unpaid,javascript:alert(1),"Quoted, note"',
    'INV-2,Bad Date,b@example.com,500,USD,2026-02-30,Unpaid,,Invalid Feb 30',
    'INV-3,Neg Amt,c@example.com,-100,USD,2026-11-01,Unpaid,,Negative amount',
  ].join('\r\n');

  const res = analyzeInvoices(dirtyCsv, { asOfDate: '2026-11-27' });
  assert.deepEqual(res.parseErrors, []);
  assert.equal(res.ready.length, 1);
  assert.equal(res.ready[0].amountCents, 125050);
  assert.equal(res.ready[0].paymentLink, '');
  assert.ok(!res.ready[0].emailBody.includes('javascript:'));

  // Formula neutralization in updated tracker CSV + missing tracking columns auto-added
  const updated = buildUpdatedTrackerCsv(res);
  assert.ok(updated.includes('Reminder Count,Last Reminded,Last Stage'));
  assert.ok(updated.includes(",'=CMD|"));
  assert.ok(updated.includes(',1,2026-11-27,Stage 2: Firm Follow-Up (8-21d)'));

  // Bad closing quote must return parseError
  const badQuote = analyzeInvoices('Invoice ID,Amount,Due Date\n"INV-1"extra,100,2026-11-01\n', { asOfDate: '2026-11-27' });
  assert.equal(badQuote.parseErrors.length, 1);
  assert.match(badQuote.parseErrors[0], /closing quote/i);
});

test('Bugbot regressions: UTC textual dates, credit memos, dotted currencies, duplicate ID quarantine, alias priority, Last Reminded validation, ragged rows', () => {
  // 1. Strict UTC textual dates (no TZ shift, no rollover, no bogus "INV-1041")
  assert.equal(parseDateUtc('Nov 19, 2026').toISOString().slice(0, 10), '2026-11-19');
  assert.equal(parseDateUtc('19 Nov 2026').toISOString().slice(0, 10), '2026-11-19');
  assert.equal(parseDateUtc('Feb 30, 2026'), null);
  assert.equal(parseDateUtc('Nov 31, 2026'), null);
  assert.equal(parseDateUtc('INV-1041'), null);

  // 2. Credit memos & strict currency grammar
  assert.equal(parseAmountCents('$(1,250.00)'), -125000);
  assert.equal(parseAmountCents('USD (500.00)'), -50000);
  assert.equal(parseAmountCents('($500.00) CR'), -50000);
  assert.equal(parseAmountCents('Rs. 500'), 50000);
  assert.equal(parseAmountCents('1.250,500'), 125050);
  assert.equal(parseAmountCents('1.250.000'), 125000000);
  assert.ok(Number.isNaN(parseAmountCents('Net 30')));
  assert.ok(Number.isNaN(parseAmountCents('100 + 200')));
  assert.ok(Number.isNaN(parseAmountCents('1e5')));

  // 3. Duplicate Invoice IDs (case-insensitive & Paid+Unpaid) quarantined from AR totals & ready queue
  const dupCsv = [
    'Invoice ID,Client Name,Client Email,Amount,Due Date,Status',
    'INV-500,Alice,a@example.com,500,2026-11-01,Paid',
    'inv-500,Alice,a@example.com,500,2026-11-01,Unpaid',
    'INV-501,Bob,b@example.com,300,2026-11-01,Unpaid',
  ].join('\n');
  const dupRes = analyzeInvoices(dupCsv, { asOfDate: '2026-11-27' });
  assert.equal(dupRes.totalOverdueCount, 1);
  assert.equal(dupRes.ready.length, 1);
  assert.equal(dupRes.ready[0].invoiceId, 'INV-501');
  assert.ok(dupRes.warnings.some(w => /Duplicate Invoice ID/i.test(w)));

  // 4. Header alias priority: Invoice ID beats ID; Balance Due beats Total
  const aliasCsv = 'ID,Invoice ID,Client Name,Client Email,Total,Balance Due,Due Date,Status\n1,INV-999,Alice,alice@example.com,5000.00,1000.00,2026-11-01,Unpaid\n';
  const aliasRes = analyzeInvoices(aliasCsv, { asOfDate: '2026-11-27' });
  assert.equal(aliasRes.ready[0].invoiceId, 'INV-999');
  assert.equal(aliasRes.ready[0].amountCents, 100000);

  // 5. Invalid & future Last Reminded handling + leading space before quoted field
  const cdCsv = [
    'Invoice ID,Client Name,Client Email,Amount,Due Date,Status,Last Reminded',
    'INV-1, "Acme, Inc.",a@example.com,500,2026-11-01,Unpaid,2026-12-02',
    'INV-2,Beta,b@example.com,500,2026-11-01,Unpaid,last week',
  ].join('\n');
  const cdRes = analyzeInvoices(cdCsv, { asOfDate: '2026-11-27', minDaysBetweenReminders: 5 });
  assert.equal(cdRes.ready.length, 0);
  assert.ok(cdRes.skipped[0].reason.includes('in the future'));
  assert.ok(!cdRes.skipped[0].reason.includes('-5d ago'));
  assert.ok(cdRes.skipped[1].reason.includes('Invalid Last Reminded'));
  assert.equal(cdRes.skipped[0].clientName, 'Acme, Inc.');
  // With cooldown = 0, future Last Reminded emits warning but allows reminding
  const cdZero = analyzeInvoices(cdCsv, { asOfDate: '2026-11-27', minDaysBetweenReminders: 0 });
  assert.equal(cdZero.ready.length, 1);
  assert.equal(cdZero.ready[0].invoiceId, 'INV-1');

  // 6. Ragged rows (non-empty values past the header) are skipped and block the tracker export
  const raggedCsv = 'Invoice ID,Amount,Due Date\nINV-1,100,2026-11-01,EXTRA_1\nINV-2,100,2026-12-15,EXTRA_2\n';
  const raggedRes = analyzeInvoices(raggedCsv, { asOfDate: '2026-11-27' });
  assert.equal(raggedRes.ready.length, 0);
  assert.equal(raggedRes.totalOverdueCount, 0);
  assert.deepEqual(raggedRes.overflowLines, [2, 3]);
  assert.equal(buildUpdatedTrackerCsv(raggedRes), null);
});

test('An unquoted thousands comma can never put the wrong amount in a reminder', () => {
  const csv = 'Invoice ID,Client Email,Due Date,Amount\nINV-1,a@example.com,2026-11-01,1,250.00\nINV-2,b@example.com,2026-11-01,"1,250.00"\n';
  const res = analyzeInvoices(csv, { asOfDate: '2026-11-27' });
  assert.deepEqual(res.ready.map(r => [r.invoiceId, r.amountCents]), [['INV-2', 125000]]);
  assert.equal(res.skipped[0].invoiceId, 'INV-1');
  assert.match(res.skipped[0].reason, /quote values that contain commas/);
  // Trailing empty cells (common in spreadsheet exports) are harmless and tolerated
  const trailing = analyzeInvoices('Invoice ID,Client Email,Amount,Due Date\nINV-3,c@example.com,90,2026-11-01,,\n', { asOfDate: '2026-11-27' });
  assert.equal(trailing.ready.length, 1);
  assert.ok(buildUpdatedTrackerCsv(trailing));
});

test('Day/month order is detected per file; mixed orders are refused; unsettled files warn', () => {
  const header = 'Invoice ID,Client Email,Amount,Due Date';
  const dmy = analyzeInvoices([header, 'INV-1,a@example.com,100,25/10/2026', 'INV-2,b@example.com,100,05/11/2026'].join('\n'), { asOfDate: '2026-11-27' });
  assert.deepEqual(dmy.parseErrors, []);
  assert.equal(dmy.ready.find(r => r.invoiceId === 'INV-2').dueDate, '2026-11-05');
  assert.equal(dmy.ready.find(r => r.invoiceId === 'INV-1').dueDate, '2026-10-25');

  const mdy = analyzeInvoices([header, 'INV-1,a@example.com,100,10/25/2026', 'INV-2,b@example.com,100,05/11/2026'].join('\n'), { asOfDate: '2026-11-27' });
  assert.equal(mdy.ready.find(r => r.invoiceId === 'INV-2').dueDate, '2026-05-11');

  const mixed = analyzeInvoices([header, 'INV-1,a@example.com,100,25/10/2026', 'INV-2,b@example.com,100,10/25/2026'].join('\n'), { asOfDate: '2026-11-27' });
  assert.equal(mixed.parseErrors.length, 1);
  assert.match(mixed.parseErrors[0], /YYYY-MM-DD/);

  const unsure = analyzeInvoices([header, 'INV-1,a@example.com,100,05/11/2026'].join('\n'), { asOfDate: '2026-11-27' });
  assert.ok(unsure.warnings.some(w => /read as month\/day/.test(w)));
  const iso = analyzeInvoices([header, 'INV-1,a@example.com,100,2026-11-05'].join('\n'), { asOfDate: '2026-11-27' });
  assert.ok(!iso.warnings.some(w => /month\/day/.test(w)));
});

test('Reminders are signed only with the sender details given, never a placeholder identity', () => {
  const csv = generateSampleInvoicesCsv('2026-11-27');
  const anon = analyzeInvoices(csv, { asOfDate: '2026-11-27' });
  for (const r of anon.ready) {
    assert.doesNotMatch(r.emailBody, /Alex Rivera|Northstar|Accounts Team|Our Company/);
    assert.match(r.emailBody, /(Best|Thanks|Regards),$/);
  }
  const signed = analyzeInvoices(csv, { asOfDate: '2026-11-27', senderName: 'Kai', companyName: 'Kai Studio' });
  assert.ok(signed.ready.every(r => r.emailBody.endsWith('Kai\nKai Studio')));
});

test('An exported tracker feeds straight back in: formula guards are undone and cooldown applies', () => {
  const csv = 'Invoice ID,Client Name,Client Email,Amount,Due Date,Notes\nINV-1,=Acme,a@example.com,100,2026-11-01,-see email thread\n';
  const first = analyzeInvoices(csv, { asOfDate: '2026-11-27' });
  assert.equal(first.ready.length, 1);
  const tracker = buildUpdatedTrackerCsv(first);
  assert.match(tracker, /,'=Acme,/);
  const second = analyzeInvoices(tracker, { asOfDate: '2026-11-27' });
  assert.equal(second.ready.length, 0);
  assert.equal(second.skipped[0].reasonKind, 'cooldown');
  assert.equal(second.skipped[0].clientName, '=Acme');
  const later = analyzeInvoices(tracker, { asOfDate: '2026-12-05' });
  assert.equal(later.ready[0].reminderCount, 1);
  assert.equal(later.ready[0].notes, '-see email thread');
});

test('Selective stamping only updates checked rows in updated-invoice-log.csv', () => {
  const csv = generateSampleInvoicesCsv('2026-11-27');
  const res = analyzeInvoices(csv, { asOfDate: '2026-11-27' });
  const onlyFirst = res.ready[0];
  const updated = buildUpdatedTrackerCsv(res, [onlyFirst.rowIndex]);
  const lines = updated.trim().split('\n');
  const inv1015Line = lines.find(l => l.startsWith('INV-1015,'));
  const inv1041Line = lines.find(l => l.startsWith('INV-1041,'));
  assert.ok(inv1015Line.includes(',4,2026-11-27,Stage 4: Final Notice (46+d),'));
  assert.ok(inv1041Line.includes(',0,,,'));
});

test('Fuzz (250 randomized ledgers) & 10,000-invoice scale invariants: exact integer cents, 0 NaNs, fast execution', () => {
  let rng = 20261127;
  const rand = () => ((rng = (rng * 1664525 + 1013904223) >>> 0) / 4294967296);
  const currencies = ['USD', 'EUR', 'GBP', 'CAD'];
  const statuses = ['Unpaid', 'Unpaid', 'Unpaid', 'Paid', 'Paused', 'Void', 'Disputed'];

  for (let c = 0; c < 250; c++) {
    const rows = ['Invoice ID,Client Name,Client Email,Amount,Currency,Due Date,Status,Last Reminded'];
    const n = 2 + Math.floor(rand() * 25);
    for (let i = 0; i < n; i++) {
      const amt = ((Math.floor(rand() * 500000) - 5000) / 100).toFixed(2);
      const dayOffset = Math.floor(rand() * 90) - 15;
      const due = new Date(Date.UTC(2026, 10, 27) - dayOffset * 86400000).toISOString().slice(0, 10);
      const email = rand() > 0.15 ? `c${i}@example.com` : '';
      const lastRem = rand() > 0.6 ? new Date(Date.UTC(2026, 10, 27) - Math.floor(rand() * 12) * 86400000).toISOString().slice(0, 10) : '';
      rows.push(`INV-${i},Client ${i},${email},${amt},${currencies[i % currencies.length]},${due},${statuses[Math.floor(rand() * statuses.length)]},${lastRem}`);
    }
    const res = analyzeInvoices(rows.join('\n'), { asOfDate: '2026-11-27' });
    assert.deepEqual(res.parseErrors, []);
    // Bucket cents sum must exactly equal totalCents for every currency
    for (const cg of res.totalsByCurrency) {
      const sumBuckets = cg.buckets.b1.cents + cg.buckets.b2.cents + cg.buckets.b3.cents + cg.buckets.b4.cents;
      assert.equal(sumBuckets, cg.totalCents, `Bucket sum mismatch in fuzz case ${c}`);
      const countBuckets = cg.buckets.b1.count + cg.buckets.b2.count + cg.buckets.b3.count + cg.buckets.b4.count;
      assert.equal(countBuckets, cg.totalCount);
    }
  }

  // 10,000-invoice benchmark
  const bigRows = ['Invoice ID,Client Name,Client Email,Amount,Currency,Due Date,Status,Reminder Count,Last Reminded,Last Stage'];
  for (let i = 0; i < 10000; i++) {
    const due = i % 4 === 0 ? '2026-11-24' : i % 4 === 1 ? '2026-11-12' : i % 4 === 2 ? '2026-10-25' : '2026-09-15';
    bigRows.push(`INV-${i},Client ${i},c${i}@example.com,100.01,USD,${due},Unpaid,0,,`);
  }
  const t0 = performance.now();
  const bigRes = analyzeInvoices(bigRows.join('\n'), { asOfDate: '2026-11-27' });
  const elapsedMs = performance.now() - t0;
  assert.equal(bigRes.totalOverdueCount, 10000);
  assert.equal(bigRes.ready.length, 10000);
  assert.equal(bigRes.totalsByCurrency[0].totalCents, 100010000);
  assert.ok(elapsedMs < 1500, `10k invoice analysis too slow: ${elapsedMs.toFixed(1)}ms`);
});

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
test('free page and docs price the n8n pack at $10 and cite 13 working nodes', () => {
  const page = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const release = fs.readFileSync(path.join(ROOT, 'RELEASE.md'), 'utf8');
  for (const text of [page, readme, release]) {
    assert.match(text, /\$10/);
    assert.match(text, /13 working nodes/);
    assert.doesNotMatch(text, /\$29\b/);
    assert.doesNotMatch(text, /18 nodes/);
  }
});

test('public/index.html is a fresh, repeatable build with no personal address or sample identity baked in', () => {
  const env = { ...process.env };
  for (const key of ['PAYHIP_URL', 'SERVICE_URL', 'CONTACT_EMAIL']) delete env[key];
  const before = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  for (let run = 0; run < 2; run++) {
    execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build.mjs')], { cwd: ROOT, env });
    assert.equal(fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8'), before, 'public/index.html is stale: run npm run build and commit it');
  }
  const pro = fs.readFileSync(path.join(ROOT, 'release', 'overdue-invoice-chaser-pro.html'), 'utf8');
  for (const html of [before, pro]) {
    assert.doesNotMatch(html, /mailto:[^"]*@gmail\.com|value="Alex Rivera"|value="Northstar/);
    assert.doesNotMatch(html, /\uFFFD/);
  }
  assert.doesNotMatch(pro, /payhip\.com|fonts\.googleapis/);
});

test('accounting exports: chase the open balance, use the invoice number, skip drafts and uncollectible invoices', () => {
  const asOfDate = '2026-12-03';
  const fresh = analyzeInvoices(
    'Invoice #,Client,Email,Date Issued,Due Date,Amount,Outstanding,Status\n' +
    '0000012,Acme LLC,ap@acme.test,2026-10-01,2026-10-31,1000.00,400.00,partial\n' +
    '0000013,Beta,b@beta.test,2026-11-01,2026-11-15,90.00,90.00,draft\n',
    { asOfDate, senderName: 'Sam' }
  );
  assert.deepEqual(fresh.ready.map(r => [r.invoiceId, r.amountFormatted]), [['0000012', '$400.00']]);
  assert.equal(fresh.skipped[0].reason, 'Status is "draft"');
  assert.match(fresh.warnings.join('\n'), /Using "Outstanding" as the amount owed \(also found "Amount"\)/);

  const stripe = analyzeInvoices(
    'id,Number,Customer Email,Amount Due,Amount Paid,Amount Remaining,Currency,Due Date,Status\n' +
    'in_1,ABC-0001,x@y.test,500.00,200.00,300.00,usd,2026-11-01,open\n' +
    'in_2,ABC-0002,z@y.test,80.00,0.00,80.00,usd,2026-11-10,uncollectible\n' +
    'in_3,ABC-0003,q@y.test,70.00,0.00,70.00,usd,2026-11-10,Written_Off\n',
    { asOfDate, senderName: 'Sam' }
  );
  assert.deepEqual(stripe.ready.map(r => [r.invoiceId, r.amountFormatted]), [['ABC-0001', '$300.00']]);
  assert.equal(stripe.skipped.length, 2);

  const qbo = analyzeInvoices(
    'Date,Transaction Type,Num,Name,Email,Due Date,Amount,Open Balance\n10/01/2026,Invoice,1001,Acme LLC,ap@acme.test,10/31/2026,"1,000.00",400.00\n',
    { asOfDate, senderName: 'Sam' }
  );
  assert.deepEqual(qbo.parseErrors, []);
  assert.deepEqual(qbo.ready.map(r => [r.invoiceId, r.clientName, r.amountFormatted]), [['1001', 'Acme LLC', '$400.00']]);
});
