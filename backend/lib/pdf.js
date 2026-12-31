/**
 * Small PDF toolkit for receipts and statements (pdfkit): Arabic and English on the same page.
 *
 * pdfkit shapes Arabic letters (fontkit) but lays words out left to right and has no bidi, so every line is
 * drawn here: the Unicode bidi levels of the line (bidi-js) give its runs, the runs are put in visual order and
 * each run is drawn as one piece (fontkit reverses the glyphs of an Arabic run itself).
 *   iso(s)  keeps a number / date / reference in one piece inside Arabic text ("2027-01-05", "TB-AB12CD", "5%").
 *
 * Font: IBM Plex Sans Arabic (Arabic + Latin), SIL Open Font License — assets/fonts/OFL.txt.
 */
const path = require('path');
const PDFDocument = require('pdfkit');
const bidi = require('bidi-js')();

const FONTS = path.join(__dirname, '..', 'assets', 'fonts');
const ISO = /[\u2066-\u2069]/g;
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '<': '>', '>': '<', '«': '»', '»': '«' };

const iso = s => '\u2066' + String(s) + '\u2069';

/** A4 document with the two weights registered as 'r' (regular) and 'b' (semibold). */
function newDoc(info = {}) {
  const doc = new PDFDocument({ size: 'A4', margin: 0, info, bufferPages: true });
  doc.registerFont('r', path.join(FONTS, 'IBMPlexSansArabic-Regular.ttf'));
  doc.registerFont('b', path.join(FONTS, 'IBMPlexSansArabic-SemiBold.ttf'));
  doc.font('r');
  return doc;
}

/** the runs of one line in visual order (left → right): [{ text }]. dir: 'rtl' | 'ltr' | undefined (from the first letter) */
function visualRuns(text, dir) {
  const { levels } = bidi.getEmbeddingLevels(text, dir);
  let runs = [];
  for (let i = 0; i < text.length; i++) {
    const last = runs[runs.length - 1];
    if (last && last.lv === levels[i]) last.s += text[i]; else runs.push({ lv: levels[i], s: text[i] });
  }
  // rule L2: from the highest level down to the lowest odd level, reverse every sequence at that level or higher
  const max = Math.max(...runs.map(r => r.lv));
  const lowestOdd = Math.min(...runs.map(r => (r.lv % 2 ? r.lv : r.lv + 1)));
  for (let l = max; l >= lowestOdd; l--) {
    const out = [];
    for (let i = 0; i < runs.length;) {
      if (runs[i].lv < l) { out.push(runs[i++]); continue; }
      let j = i; while (j < runs.length && runs[j].lv >= l) j++;
      out.push(...runs.slice(i, j).reverse()); i = j;
    }
    runs = out;
  }
  return runs
    .map(r => {
      let s = r.s.replace(ISO, '');
      // an Arabic run: mirrored brackets, and no-break spaces (pdfkit drops a plain space inside a reversed run)
      if (r.lv % 2) s = s.replace(/[()[\]<>«»]/g, c => MIRROR[c]).replace(/ /g, '\u00A0');
      return { text: s };
    })
    .filter(r => r.text);
}

const widthOf = (doc, text) => doc.widthOfString(String(text).replace(ISO, ''));

/**
 * one line, no wrapping. rtl = an Arabic document (start = right); align: 'start' | 'end' | 'center'.
 * The line's own direction follows its first letter, so an English address stays English inside an Arabic page.
 */
function line(doc, text, x, y, w, { rtl = false, align = 'start', dir } = {}) {
  const runs = visualRuns(String(text), dir);
  const widths = runs.map(r => doc.widthOfString(r.text));
  const total = widths.reduce((a, b) => a + b, 0);
  const right = (align === 'start' && rtl) || (align === 'end' && !rtl);
  let cx = align === 'center' ? x + (w - total) / 2 : right ? x + w - total : x;
  runs.forEach((r, i) => { doc.text(r.text, cx, y, { lineBreak: false }); cx += widths[i]; });
  return total;
}

/** wrapped text in a box; returns the y under it. Lines break at spaces (a word longer than the box is not split). */
function text(doc, str, x, y, w, { rtl = false, align = 'start', size = 10, font = 'r', color = '#1F2430', gap = 1.45 } = {}) {
  doc.font(font).fontSize(size).fillColor(color);
  const lh = size * gap;
  for (const para of String(str ?? '').split('\n')) {
    const dir = /[\u0590-\u08FF]/.test(para.replace(/\u2066[^\u2069]*\u2069/g, '')) ? undefined : 'ltr';
    const words = para.split(' ');
    let cur = '';
    for (const word of words) {
      const next = cur ? cur + ' ' + word : word;
      if (cur && widthOf(doc, next) > w) { line(doc, cur, x, y, w, { rtl, align, dir }); y += lh; cur = word; } else cur = next;
    }
    line(doc, cur, x, y, w, { rtl, align, dir }); y += lh;
  }
  return y;
}

/** PDF as a Buffer */
function toBuffer(doc) {
  return new Promise((resolve, reject) => {
    const parts = [];
    doc.on('data', c => parts.push(c));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    doc.on('error', reject);
    doc.end();
  });
}

/** dates in Muscat time with Latin digits: "5 January 2027" / "5 يناير 2027" */
const dateText = (d, lang, withTime = false) => {
  const x = new Date(d);
  if (isNaN(x)) return '';
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB', {
    timeZone: 'Asia/Muscat', day: 'numeric', month: 'long', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {})
  }).format(x);
};
/** 1157 → 1,157.000 (Western digits, three decimals as the rial has) */
const amount = n => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const money = n => 'OMR ' + amount(n);

module.exports = { newDoc, text, line, widthOf, iso, toBuffer, dateText, money, amount, visualRuns };
