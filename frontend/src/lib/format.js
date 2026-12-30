/**
 * Formatting helpers — the same output as helpers() in the old server.js.
 * Dates and times are shown in the business time zone (Asia/Muscat), whatever the browser's zone is.
 */
export const DEFAULT_TZ = 'Asia/Muscat';

/** YYYY-MM-DD of a moment in the business time zone (lib/data.js dayKey) */
export const dayKey = (d, tz = DEFAULT_TZ) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(d));
export const todayKey = (tz = DEFAULT_TZ) => dayKey(Date.now(), tz);
export const addDays = (key, n) => { const d = new Date(key + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export const num = (n, d = 3) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const omr = n => num(n, 3);
export const omr0 = n => num(n, 0);

export const shortName = n => { const p = String(n || '').split(' '); return p.length > 1 && !/\.$/.test(p[0]) ? `${p[0]} ${p[p.length - 1][0]}.` : n; };
export const initials = n => String(n || '').split(' ').filter(w => !/^(Al|A\.)$/i.test(w)).map(w => w[0]).slice(0, 2).join('').toUpperCase();

/** Language-bound helpers: t() comes from i18n */
export function makeFormat(lang, t, tz = DEFAULT_TZ) {
  const loc = lang === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB';
  const fmt = (iso, opts) => new Intl.DateTimeFormat(loc, { timeZone: tz, ...opts }).format(new Date(iso));
  const date = iso => fmt(iso, { weekday: 'short', day: 'numeric', month: 'short' });
  return {
    num, omr, omr0, shortName, initials,
    L: o => (o && typeof o === 'object' ? o[lang] ?? o.en : o),
    time: iso => fmt(iso, { hour: '2-digit', minute: '2-digit', hour12: false }),
    day: iso => {
      const k = dayKey(iso, tz), today = todayKey(tz);
      if (k === today) return t('app.today');
      if (k === addDays(today, 1)) return lang === 'ar' ? 'غداً' : 'Tomorrow';
      if (k === addDays(today, -1)) return lang === 'ar' ? 'أمس' : 'Yesterday';
      return date(iso);
    },
    date,
    serviceLabel: b => t('service.' + b.label),
    todayLabel: () => date(new Date().toISOString()),
    dayKey: d => dayKey(d, tz),
    todayKey: () => todayKey(tz)
  };
}
