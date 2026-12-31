/**
 * Monthly statement of a business account as a PDF (Arabic or English): every trip of the month for the
 * account's customer, what was paid and what is due. The account's agreed discount is taken off the amount due
 * (trips already paid by card were charged in full when they were paid).
 *
 * Seller details: .env SITE_NAME, SITE_ADDRESS_EN / SITE_ADDRESS_AR, SITE_PHONE (or OPS_PHONE), SITE_EMAIL,
 * SITE_VAT_NUMBER — the same names the website uses; anything not set is left out.
 */
const db = require('../lib/db');
const pdf = require('../lib/pdf');
const { r3 } = require('../lib/util');

const VAT = 0.05;
const T = {
  en: {
    title: 'Statement of account', month: 'Month', issued: 'Issued', account: 'Account', statementNo: 'Statement No.', summary: 'Summary', details: 'Trips this month', billedTo: 'Billed to', from: 'From', billing: 'Billing',
    monthly: 'Monthly invoice', per_trip: 'Per trip', discount: 'Agreed discount', vatNo: 'VAT No.',
    date: 'Date · booking', ref: 'Booking', service: 'Service', route: 'Trip', amount: 'Amount', status: 'Status',
    paid: 'Paid', due: 'Due', refunded: 'Refunded', fee: 'Cancellation fee',
    trips: 'Trips', total: 'Trips total (incl. VAT)', paidTotal: 'Already paid', open: 'Unpaid trips', less: 'Account discount {d}%',
    amountDue: 'Amount due', vatIn: 'of which VAT 5%', none: 'No trips this month.', page: 'Page {n} of {m}',
    thanks: 'Please quote the statement number when paying. Thank you for travelling with The Billion.',
    services: { transfer: 'Transfer', hourly: 'By the hour', city: 'City to city', rental: 'Car rental', airport: 'Airport services' }
  },
  ar: {
    title: 'كشف حساب', month: 'الشهر', issued: 'تاريخ الإصدار', account: 'الحساب', statementNo: 'رقم الكشف', summary: 'الملخص', details: 'رحلات الشهر', billedTo: 'إلى', from: 'من', billing: 'الفوترة',
    monthly: 'فاتورة شهرية', per_trip: 'لكل رحلة', discount: 'الخصم المتفق عليه', vatNo: 'الرقم الضريبي',
    date: 'التاريخ · الحجز', ref: 'الحجز', service: 'الخدمة', route: 'الرحلة', amount: 'المبلغ', status: 'الحالة',
    paid: 'مدفوع', due: 'مستحق', refunded: 'مسترد', fee: 'رسوم إلغاء',
    trips: 'عدد الرحلات', total: 'مجموع الرحلات (شامل الضريبة)', paidTotal: 'المدفوع سابقاً', open: 'رحلات غير مدفوعة', less: 'خصم الحساب {d}%',
    amountDue: 'المبلغ المستحق', vatIn: 'منها ضريبة القيمة المضافة 5%', none: 'لا توجد رحلات في هذا الشهر.', page: 'صفحة {n} من {m}',
    thanks: 'يرجى ذكر رقم الكشف عند الدفع. شكراً لاختيارك ذا بيليون.',
    services: { transfer: 'توصيل', hourly: 'بالساعة', city: 'بين المدن', rental: 'استئجار سيارة', airport: 'خدمات المطار' }
  }
};
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
const isSet = v => v && !String(v).startsWith('[');
const MUSCAT = 4 * 3600e3;

/** "2026-12" → UTC bounds of that month in Muscat time */
function monthBounds(month) {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(month || ''));
  if (!m) throw fail('Please choose a month (YYYY-MM).');
  const start = new Date(Date.UTC(+m[1], +m[2] - 1, 1) - MUSCAT);
  const end = new Date(Date.UTC(+m[1], +m[2], 1) - MUSCAT);
  return { start, end, label: new Date(Date.UTC(+m[1], +m[2] - 1, 15)) };
}
const monthName = (d, lang) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
const shortDate = d => new Date(new Date(d).getTime() + MUSCAT).toISOString().slice(0, 10);
const clip = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s));

async function statementData(accountId, month) {
  const a = await db.one('SELECT * FROM accounts WHERE id = ?', [accountId]);
  if (!a) throw fail('Account not found.', 404);
  const { start, end, label } = monthBounds(month);
  const rows = await db.q(
    `SELECT ref, service, pickup_at, pickup, dropoff, status, amount, refund, pay_status, no_show_amount
       FROM bookings WHERE customer_id = ? AND pickup_at >= ? AND pickup_at < ? ORDER BY pickup_at, ref`, [a.customer_id, start, end]);
  const trips = rows
    // a cancelled trip only appears when a fee was kept
    .filter(b => b.status !== 'cancelled' || Number(b.amount) - Number(b.refund) > 0)
    .map(b => {
      const charge = r3(Number(b.amount) - Number(b.refund || 0));
      const state = b.pay_status === 'refunded' ? 'refunded' : b.pay_status === 'paid' ? 'paid' : 'due';
      return { ref: b.ref, service: b.service, at: b.pickup_at, route: [b.pickup, b.dropoff].filter(Boolean).join(' → '), charge, state, fee: b.status === 'cancelled' };
    });
  const total = r3(trips.reduce((t, x) => t + (x.state === 'refunded' ? 0 : x.charge), 0));
  const paid = r3(trips.filter(x => x.state === 'paid').reduce((t, x) => t + x.charge, 0));
  const open = r3(trips.filter(x => x.state === 'due').reduce((t, x) => t + x.charge, 0));
  const discountPct = Number(a.discount) || 0;
  const discount = r3((open * discountPct) / 100);
  const due = r3(open - discount);
  return { account: a, month, label, trips, total, paid, open, discountPct, discount, due, vat: r3(due - due / (1 + VAT)) };
}

/** → { buffer, filename } */
async function statementPdf(accountId, month, langWanted) {
  const s = await statementData(accountId, month);
  const a = s.account;
  const lang = langWanted === 'ar' ? 'ar' : 'en';
  const t = T[lang], rtl = lang === 'ar';

  const doc = pdf.newDoc({ Title: `Statement ${a.name} ${s.month} — The Billion`, Author: 'The Billion' });
  const W = doc.page.width, H = doc.page.height, M = 48, CW = W - 2 * M;
  const X = (x, w) => (rtl ? M + CW - x - w : M + x);
  const ink = '#0F1319', mute = '#6B7280', line = '#E3E5E9', gold = '#B39670';
  const txt = (str, x, y, w, o = {}) => pdf.text(doc, str, X(x, w), y, w, { rtl, ...o });
  const env = process.env;

  // header band
  doc.rect(0, 0, W, 112).fill(ink);
  doc.font('b').fontSize(20).fillColor('#FFFFFF');
  pdf.line(doc, 'THE BILLION', X(0, 260), 40, 260, { rtl: false, align: rtl ? 'end' : 'start' });
  doc.font('r').fontSize(9).fillColor(gold);
  pdf.line(doc, 'CHAUFFEUR · RENTAL · AIRPORT', X(0, 260), 68, 260, { rtl: false, align: rtl ? 'end' : 'start' });
  txt(t.title, CW - 280, 36, 280, { size: 20, font: 'b', color: '#FFFFFF', align: 'end' });
  txt(monthName(s.label, lang), CW - 280, 68, 280, { size: 10, color: '#C9CDD4', align: 'end' });

  // seller · account
  let y = 132;
  const seller = [env.SITE_NAME || 'The Billion', rtl ? env.SITE_ADDRESS_AR : env.SITE_ADDRESS_EN, env.SITE_PHONE || env.OPS_PHONE, env.SITE_EMAIL].filter(isSet);
  const web = String(env.WEBSITE_URL || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (web && !/localhost|127\.0\.0\.1/.test(web)) seller.push(web);
  if (isSet(env.SITE_VAT_NUMBER)) seller.push(`${t.vatNo} ${pdf.iso(env.SITE_VAT_NUMBER)}`);
  txt(t.from, 0, y, 230, { size: 8.5, color: mute });
  let ys = y + 14;
  seller.forEach((v, i) => { ys = txt(i ? (/^\+?[\d\s]+$/.test(v) || /@|\//.test(v) ? pdf.iso(v) : v) : v, 0, ys, 230, { size: i ? 9.5 : 11, font: i ? 'r' : 'b', color: ink }); });

  txt(t.billedTo, CW - 260, y, 260, { size: 8.5, color: mute });
  let ya = txt(a.name, CW - 260, y + 14, 260, { size: 11, font: 'b', color: ink });
  for (const v of [a.contact, a.email].filter(Boolean)) ya = txt(pdf.iso(v), CW - 260, ya, 260, { size: 9.5, color: ink });
  const statementNo = `${String(a.id).toUpperCase()}-${s.month.replace('-', '')}`;
  const facts = [[t.statementNo, pdf.iso(statementNo)], [t.month, monthName(s.label, lang)], [t.billing, t[a.billing] || a.billing], [t.issued, pdf.dateText(new Date(), lang)]];
  if (s.discountPct) facts.push([t.discount, pdf.iso(`${s.discountPct}%`)]);
  ya += 6;
  for (const [k, v] of facts) { txt(k, CW - 260, ya, 110, { size: 9, color: mute }); txt(v, CW - 150, ya, 150, { size: 9.5, color: ink, align: 'end' }); ya += 15; }
  y = Math.max(ys, ya) + 16;

  // totals
  doc.moveTo(M, y).lineTo(W - M, y).lineWidth(0.8).strokeColor(line).stroke();
  y += 14;
  txt(t.summary, 0, y, 200, { size: 8.5, font: 'b', color: mute });
  y += 18;
  const totals = [[t.trips, pdf.iso(s.trips.length)], [t.total, pdf.iso(pdf.money(s.total))], [t.paidTotal, pdf.iso(pdf.money(s.paid))], [t.open, pdf.iso(pdf.money(s.open))]];
  if (s.discount) totals.push([fill(t.less, { d: s.discountPct }), pdf.iso('− ' + pdf.money(s.discount))]);
  for (const [k, v] of totals) { txt(k, CW - 300, y, 180, { size: 9.5, color: mute }); txt(v, CW - 120, y, 120, { size: 9.5, color: ink, align: 'end' }); y += 17; }
  doc.moveTo(X(CW - 300, 300), y + 2).lineTo(X(CW - 300, 300) + 300, y + 2).lineWidth(0.8).strokeColor(line).stroke();
  y += 10;
  txt(t.amountDue, CW - 300, y, 180, { size: 12, font: 'b', color: ink });
  txt(pdf.iso(pdf.money(s.due)), CW - 120, y, 120, { size: 12, font: 'b', color: ink, align: 'end' });
  y += 20;
  txt(t.vatIn, CW - 300, y, 180, { size: 8.5, color: mute });
  txt(pdf.iso(pdf.money(s.vat)), CW - 120, y, 120, { size: 8.5, color: mute, align: 'end' });
  y += 30;

  // trips table
  txt(t.details, 0, y, 200, { size: 8.5, font: 'b', color: mute });
  y += 18;
  const cols = [
    { k: 'date', x: 0, w: 88 }, { k: 'service', x: 90, w: 76 },
    { k: 'route', x: 168, w: CW - 168 - 124 }, { k: 'amount', x: CW - 120, w: 66, end: true }, { k: 'status', x: CW - 52, w: 52, end: true }
  ];
  const head = () => {
    doc.rect(M, y, CW, 24).fill('#F4F5F7');
    for (const c of cols) txt(t[c.k], c.x + (c.end ? 0 : 6), y + 7, c.w - 6, { size: 8, font: 'b', color: mute, align: c.end ? 'end' : 'start' });
    y += 30;
  };
  head();
  if (!s.trips.length) { y = txt(t.none, 6, y, CW - 12, { size: 9.5, color: mute }) + 6; }
  for (const x of s.trips) {
    if (y > H - 90) { doc.addPage(); y = M; head(); }
    const stateText = x.fee ? t.fee : t[x.state];
    const color = x.state === 'paid' ? '#1E7F4F' : x.state === 'due' ? '#B3261E' : mute;
    const yDate = txt(pdf.iso(shortDate(x.at)), cols[0].x + 6, y, cols[0].w - 6, { size: 8.5, color: ink });
    const yRef = txt(pdf.iso(x.ref), cols[0].x + 6, yDate, cols[0].w - 6, { size: 7.5, color: mute });
    txt(t.services[x.service] || x.service, cols[1].x + 6, y, cols[1].w - 6, { size: 8.5, color: ink });
    const yRoute = txt(clip(x.route, 110), cols[2].x + 6, y, cols[2].w - 6, { size: 8.5, color: ink, gap: 1.3 });
    txt(pdf.iso(pdf.amount(x.charge)), cols[3].x, y, cols[3].w, { size: 8.5, color: ink, align: 'end' });
    txt(stateText, cols[4].x, y, cols[4].w, { size: 8.5, font: 'b', color, align: 'end' });
    y = Math.max(yRef, yRoute) + 6;
    doc.moveTo(M, y - 5).lineTo(W - M, y - 5).lineWidth(0.5).strokeColor(line).stroke();
  }


  // closing note
  y += 14;
  if (y > H - 70) { doc.addPage(); y = M; }
  txt(t.thanks, 0, y, CW, { size: 9.5, color: ink });

  // page numbers
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    doc.font('r').fontSize(8).fillColor(mute);
    pdf.line(doc, fill(t.page, { n: pdf.iso(i + 1), m: pdf.iso(range.count) }), M, H - 36, CW, { rtl, align: 'center' });
  }

  const safe = a.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || a.id;
  return { buffer: await pdf.toBuffer(doc), filename: `TheBillion-statement-${safe}-${s.month}.pdf` };
}

module.exports = { statementPdf, statementData, monthBounds };
