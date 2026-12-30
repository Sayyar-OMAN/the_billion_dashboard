// Language and direction before the first paint (a file, not inline, so a strict CSP allows it)
try { var l = localStorage.getItem('tb_lang') === 'ar' ? 'ar' : 'en'; document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr'; } catch (e) {}
