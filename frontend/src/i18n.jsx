/**
 * Arabic / English. Same dictionaries as the EJS dashboard: locales/en|ar merged with v2 as t('v2.…'),
 * and v2.nav merged into nav. The choice is kept in localStorage (tb_lang) and sets <html lang dir>.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import en from './locales/en.js';
import ar from './locales/ar.js';
import v2en from './locales/v2.en.js';
import v2ar from './locales/v2.ar.js';
import extra from './locales/extra.js';
import { makeFormat, DEFAULT_TZ } from './lib/format.js';

function build(base, v2, more) {
  const dict = structuredClone(base);
  dict.v2 = structuredClone(v2);
  Object.assign(dict.nav, v2.nav);
  for (const [k, v] of Object.entries(more)) dict.v2[k] = typeof v === 'string' ? v : { ...(dict.v2[k] || {}), ...v };
  return dict;
}
const LOCALES = { en: build(en, v2en, extra.en), ar: build(ar, v2ar, extra.ar) };

const look = (o, k) => k.split('.').reduce((x, p) => (x == null ? undefined : x[p]), o);
export function makeT(lang) {
  const dict = LOCALES[lang] || LOCALES.en;
  return (key, vars = {}) => {
    let v = look(dict, key); if (v === undefined) v = look(LOCALES.en, key); if (v === undefined) return key;
    return typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : v;
  };
}
/** fill('{n} hours', {n: 3}) — for texts that are already looked up */
export const fill = (s, v = {}) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

const readLang = () => { try { return localStorage.getItem('tb_lang') === 'ar' ? 'ar' : 'en'; } catch { return 'en'; } };

const I18n = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(readLang);
  const [timezone, setTimezone] = useState(DEFAULT_TZ); // replaced by /api/config
  const setLang = useCallback(l => {
    const v = l === 'ar' ? 'ar' : 'en';
    try { localStorage.setItem('tb_lang', v); } catch { /* private mode */ }
    setLangState(v);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  const value = useMemo(() => {
    const t = makeT(lang);
    return { lang, timezone, setTimezone, dir: lang === 'ar' ? 'rtl' : 'ltr', t, setLang, toggleLang: () => setLang(lang === 'ar' ? 'en' : 'ar'), ...makeFormat(lang, t, timezone) };
  }, [lang, setLang, timezone]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export const useI18n = () => useContext(I18n);
