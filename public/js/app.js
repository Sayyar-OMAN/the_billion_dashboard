/* The Billion Control — front-end behaviour (no dependencies) */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const T = (() => { try { return JSON.parse($('#i18n').textContent); } catch { return {}; } })();
  const fill = (s, v = {}) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const session = { get: k => { try { const v = sessionStorage.getItem(k); sessionStorage.removeItem(k); return v; } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} } };
  const ICON_OK = '<svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>';
  const ICON_ERR = '<svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/></svg>';

  /* ---------- helpers ---------- */
  async function api(method, url, body) {
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    if (res.status === 401) { location.href = '/login'; throw new Error('signed out'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.error || T.common?.error);
    return data;
  }
  function toast(msg, kind = 'ok') {
    const box = $('[data-toasts]'); if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast' + (kind === 'error' ? ' toast--error' : '');
    el.innerHTML = (kind === 'error' ? ICON_ERR : ICON_OK) + '<span></span>';
    el.querySelector('span').textContent = msg;
    box.appendChild(el);
    setTimeout(() => { el.classList.add('is-out'); setTimeout(() => el.remove(), 400); }, 4200);
  }
  const reloadWith = msg => { if (msg) session.set('tb_toast', msg); location.reload(); };
  const pending = session.get('tb_toast'); if (pending) setTimeout(() => toast(pending), 300);
  function confirmBox(text) {
    const dlg = $('[data-confirm-dialog]');
    if (!dlg) return Promise.resolve(true);
    $('[data-confirm-text]', dlg).textContent = text;
    dlg.returnValue = '';
    dlg.showModal();
    return new Promise(resolve => dlg.addEventListener('close', () => resolve(dlg.returnValue === 'yes'), { once: true }));
  }
  const busy = (btn, on) => btn && btn.classList.toggle('is-busy', on);

  /* ---------- sidebar ---------- */
  const shell = $('[data-shell]');
  if (shell) {
    if (store.get('tb_mini') === '1') shell.classList.add('is-mini');
    $('[data-collapse]')?.addEventListener('click', () => { shell.classList.toggle('is-mini'); store.set('tb_mini', shell.classList.contains('is-mini') ? '1' : '0'); });
    $('[data-menu]')?.addEventListener('click', () => shell.classList.add('is-open'));
    $('[data-scrim]')?.addEventListener('click', () => shell.classList.remove('is-open'));
  }
  const top = $('.top');
  const onScroll = () => top && top.classList.toggle('is-stuck', scrollY > 4);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---------- drawer ---------- */
  const drawer = $('[data-drawer]');
  const body = $('[data-drawer-body]');
  let lastFocus = null;
  async function openBooking(ref) {
    if (!drawer) return;
    lastFocus = document.activeElement;
    try {
      const res = await fetch('/partials/booking/' + encodeURIComponent(ref), { credentials: 'same-origin' });
      if (!res.ok) throw new Error();
      body.innerHTML = await res.text();
      drawer.classList.add('is-open'); drawer.setAttribute('aria-hidden', 'false');
      setTimeout(() => $('[data-drawer-close]', body)?.focus(), 50);
    } catch { toast(T.common?.error, 'error'); }
  }
  function closeDrawer() { drawer?.classList.remove('is-open'); drawer?.setAttribute('aria-hidden', 'true'); lastFocus?.focus?.(); }
  document.addEventListener('click', e => {
    const row = e.target.closest('tr[data-ref]');
    if (row && !e.target.closest('a,button,select,input')) openBooking(row.dataset.ref);
    if (e.target.closest('[data-drawer-close]')) closeDrawer();
  });
  document.addEventListener('keydown', e => {
    const row = e.target.closest?.('tr[data-ref]');
    if (row && e.key === 'Enter') openBooking(row.dataset.ref);
    if (e.key === 'Escape' && drawer?.classList.contains('is-open')) closeDrawer();
  });
  body?.addEventListener('click', async e => {
    const ref = $('[data-booking]', body)?.dataset.booking;
    const a = e.target.closest('[data-assign]');
    if (a) {
      busy(a, true);
      try { await api('POST', '/api/assign', { ref, driverId: $('[data-assign-select]', body).value }); reloadWith(`${ref} ✓`); }
      catch (err) { toast(err.message, 'error'); busy(a, false); }
    }
    const s = e.target.closest('[data-set-status]');
    if (s) {
      if (s.dataset.confirm && !(await confirmBox(s.dataset.confirm))) return;
      busy(s, true);
      try { await api('PATCH', '/api/bookings/' + encodeURIComponent(ref), { status: s.dataset.setStatus }); reloadWith(`${ref} ✓`); }
      catch (err) { toast(err.message, 'error'); busy(s, false); }
    }
  });

  /* ---------- command palette (⌘K) ---------- */
  const pal = $('[data-palette]');
  const palInput = $('[data-palette-input]');
  const palList = $('[data-palette-list]');
  const palDefault = palList?.innerHTML;
  let palIdx = 0, palTimer;
  const palItems = () => $$('.palette__item', palList);
  const palMark = () => palItems().forEach((el, i) => el.classList.toggle('is-on', i === palIdx));
  function openPalette() { pal.hidden = false; palInput.value = ''; palList.innerHTML = palDefault; palIdx = 0; palMark(); palInput.focus(); }
  const closePalette = () => { pal.hidden = true; };
  $('[data-palette-open]')?.addEventListener('click', openPalette);
  $('[data-palette-close]')?.addEventListener('click', closePalette);
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.hidden ? openPalette() : closePalette(); }
    if (pal && !pal.hidden) {
      if (e.key === 'Escape') closePalette();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = palItems().length; palIdx = (palIdx + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; palMark(); palItems()[palIdx]?.scrollIntoView({ block: 'nearest' }); }
      if (e.key === 'Enter') { e.preventDefault(); palItems()[palIdx]?.click(); }
    }
  });
  const ICONS = { booking: '<path d="M10 12h11"/><path d="M10 18h11"/><path d="M10 6h11"/><path d="M4 10h2"/><path d="M4 6h1v4"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>', customer: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>', driver: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>', car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>' };
  palInput?.addEventListener('input', () => {
    clearTimeout(palTimer);
    const q = palInput.value.trim();
    if (q.length < 2) { palList.innerHTML = palDefault; palIdx = 0; palMark(); return; }
    palTimer = setTimeout(async () => {
      try {
        const { results } = await api('GET', '/api/search?q=' + encodeURIComponent(q));
        palList.innerHTML = results.length ? '' : `<p class="palette__label">${T.palette.none}</p>`;
        results.forEach(r => {
          const a = document.createElement('a');
          a.className = 'palette__item';
          a.href = r.type === 'booking' ? '/bookings?q=' + encodeURIComponent(r.id) : r.type === 'customer' ? '/customers?q=' + encodeURIComponent(r.title) : r.type === 'driver' ? '/drivers' : '/fleet';
          a.innerHTML = `<svg class="ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[r.type]}</svg><span></span><small></small>`;
          a.querySelector('span').textContent = r.title;
          a.querySelector('small').textContent = `${T.palette[r.type]} · ${r.sub}`;
          if (r.type === 'booking' && drawer) a.addEventListener('click', ev => { ev.preventDefault(); closePalette(); openBooking(r.id); });
          palList.appendChild(a);
        });
        palIdx = 0; palMark();
      } catch {}
    }, 180);
  });

  /* ---------- chart: tooltip + table view ---------- */
  $$('[data-chart]').forEach(chart => {
    const tip = $('[data-tip-box]', chart);
    const show = el => {
      const r = el.getBoundingClientRect(), c = chart.getBoundingClientRect();
      const bar = $('.bars__bar', el)?.getBoundingClientRect() || r;
      tip.textContent = el.dataset.tip; tip.hidden = false;
      tip.style.left = (r.left - c.left + r.width / 2) + 'px'; tip.style.top = (bar.top - c.top) + 'px';
    };
    $$('[data-tip]', chart).forEach(el => {
      el.addEventListener('mouseenter', () => show(el)); el.addEventListener('focus', () => show(el));
      el.addEventListener('mouseleave', () => (tip.hidden = true)); el.addEventListener('blur', () => (tip.hidden = true));
    });
  });
  $$('.seg-bar__s').forEach(s => (s.title = s.dataset.tip));
  $$('[data-toggle-table]').forEach(btn => btn.addEventListener('click', () => {
    const card = btn.closest('.card'), chart = $('[data-chart]', card), tbl = $('[data-table-view]', card);
    const toTable = tbl.hidden;
    tbl.hidden = !toTable; chart.hidden = toTable;
    btn.textContent = toTable ? btn.dataset.labelChart : btn.dataset.labelTable;
  }));

  /* ---------- dispatch ---------- */
  const jobs = $('[data-jobs]');
  if (jobs) {
    let selected = $('.job.is-selected', jobs);
    const rank = () => {
      const cls = selected?.dataset.class;
      const cards = $$('[data-driver]');
      cards.forEach(c => { $('.tag--match', c).hidden = !cls || c.dataset.use !== cls; c.classList.remove('is-best'); });
      const best = cards.find(c => cls && c.dataset.use === cls) || cards[0];
      best?.classList.add('is-best');
      const chip = $('[data-nearest]');
      if (best && chip) chip.textContent = fill(T.dispatch.nearest, { km: best.dataset.km });
    };
    jobs.addEventListener('click', e => {
      const j = e.target.closest('[data-job]'); if (!j) return;
      selected?.classList.remove('is-selected'); selected = j; j.classList.add('is-selected'); rank();
    });
    $$('[data-assign-driver]').forEach(btn => btn.addEventListener('click', async () => {
      if (!selected) { toast(T.dispatch.select, 'error'); return; }
      const ref = selected.dataset.job, card = btn.closest('[data-driver]');
      busy(btn, true);
      try {
        await api('POST', '/api/assign', { ref, driverId: btn.dataset.assignDriver });
        const name = $('strong', card).firstChild.textContent.trim();
        selected.classList.add('is-leaving'); card.style.opacity = '0';
        setTimeout(() => reloadWith(`${ref} → ${name}`), 380);
      } catch (err) { toast(err.message, 'error'); busy(btn, false); }
    }));
    rank();
  }
  $('[data-auto-assign]')?.addEventListener('click', async e => {
    busy(e.currentTarget, true);
    try { const { assigned } = await api('POST', '/api/auto-assign', {}); reloadWith(assigned.length ? fill(T.dispatch.autoDone, { n: assigned.length }) : T.dispatch.empty); }
    catch (err) { toast(err.message, 'error'); busy(e.currentTarget, false); }
  });

  /* ---------- fleet ---------- */
  $$('[data-car-filter] button').forEach(b => b.addEventListener('click', () => {
    $$('[data-car-filter] button').forEach(x => x.classList.toggle('is-on', x === b));
    $$('.carcard').forEach(c => c.classList.toggle('is-hidden', b.dataset.f !== 'all' && c.dataset.status !== b.dataset.f));
  }));
  $$('[data-car-status]').forEach(sel => sel.addEventListener('change', async () => {
    try { await api('PATCH', '/api/cars/' + sel.dataset.carStatus, { status: sel.value }); reloadWith('✓ ' + sel.closest('.carcard').querySelector('h3').textContent); }
    catch (err) { toast(err.message, 'error'); }
  }));

  /* ---------- modals & simple forms ---------- */
  $$('[data-open]').forEach(b => b.addEventListener('click', () => $(`[data-dialog="${b.dataset.open}"]`)?.showModal()));
  $$('dialog').forEach(d => {
    $$('[data-close]', d).forEach(b => b.addEventListener('click', () => d.close()));
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
  });
  const formData = f => Object.fromEntries(new FormData(f).entries());
  const validate = f => {
    let okAll = true;
    $$('[required]', f).forEach(i => { const bad = !i.value.trim(); i.closest('.f')?.classList.toggle('is-invalid', bad); if (bad && okAll) { i.focus(); okAll = false; } });
    return okAll;
  };
  $$('form[data-form]').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault(); if (!validate(f)) return;
    const err = $('[data-error]', f), btn = $('[type="submit"]', f);
    busy(btn, true);
    try { await api('POST', f.dataset.form, formData(f)); reloadWith('✓'); }
    catch (ex) { err.textContent = ex.message; err.hidden = false; busy(btn, false); }
  }));

  /* ---------- new booking ---------- */
  const nbDlg = $('[data-new-dialog]'), nbForm = $('[data-new-form]');
  if (nbDlg && nbForm) {
    const svc = $('[data-nb-service]', nbForm);
    const show = () => {
      const v = svc.value;
      const vis = { class: v !== 'rental', car: v === 'rental', hours: v === 'hourly', days: v === 'rental', dropoff: v !== 'hourly', flight: v === 'transfer' || v === 'airport' };
      $$('[data-nb]', nbForm).forEach(el => (el.hidden = !vis[el.dataset.nb]));
    };
    svc.addEventListener('change', show); show();
    $$('[data-new-booking]').forEach(b => b.addEventListener('click', () => {
      const d = new Date(Date.now() + 4 * 3600e3); nbForm.date.value = nbForm.date.value || d.toISOString().slice(0, 10);
      $('[data-error]', nbForm).hidden = true; nbDlg.showModal(); setTimeout(() => nbForm.name.focus(), 30);
    }));
    nbForm.addEventListener('submit', async e => {
      e.preventDefault(); if (!validate(nbForm)) return;
      const btn = $('[type="submit"]', nbForm); busy(btn, true);
      try {
        const { booking } = await api('POST', '/api/bookings', formData(nbForm));
        session.set('tb_toast', fill(T.newBooking.created, { ref: booking.ref }));
        location.href = '/bookings?q=' + encodeURIComponent(booking.ref);
      } catch (ex) { const er = $('[data-error]', nbForm); er.textContent = ex.message; er.hidden = false; busy(btn, false); }
    });
  }

  /* ---------- pricing ---------- */
  const pf = $('[data-pricing]');
  if (pf) {
    const bar = $('[data-savebar]');
    const inputs = $$('input', pf);
    const initial = new Map(inputs.map(i => [i, i.type === 'checkbox' ? i.checked : i.value]));
    const check = () => {
      let dirty = false;
      inputs.forEach(i => { const d = (i.type === 'checkbox' ? i.checked : i.value) !== initial.get(i); i.classList.toggle('is-dirty', d && i.type !== 'checkbox'); dirty = dirty || d; });
      bar.classList.toggle('is-on', dirty);
    };
    pf.addEventListener('input', check); pf.addEventListener('change', check);
    $('[data-discard]', pf).addEventListener('click', () => { inputs.forEach(i => (i.type === 'checkbox' ? (i.checked = initial.get(i)) : (i.value = initial.get(i)))); check(); });
    addEventListener('beforeunload', e => { if (bar.classList.contains('is-on')) { e.preventDefault(); e.returnValue = ''; } });
    pf.addEventListener('submit', async e => {
      e.preventDefault();
      const out = { transfer: [], rental: [], airport: [] };
      $$('tr[data-group]', pf).forEach(tr => {
        const row = { id: tr.dataset.id };
        $$('input', tr).forEach(i => (row[i.name] = i.type === 'checkbox' ? i.checked : i.value));
        out[tr.dataset.group].push(row);
      });
      const btn = $('[type="submit"]', pf); busy(btn, true);
      try { await api('PUT', '/api/pricing', out); bar.classList.remove('is-on'); reloadWith(T.pricing.saved); }
      catch (ex) { toast(ex.message, 'error'); busy(btn, false); }
    });
  }

  /* ---------- payments ---------- */
  $('[data-pay-drivers]')?.addEventListener('click', async e => {
    const btn = e.currentTarget, amount = 'OMR ' + btn.dataset.amount;
    if (!(await confirmBox(fill(T.payments.confirmPay, { amount })))) return;
    busy(btn, true);
    try { await api('POST', '/api/payouts', {}); reloadWith(fill(T.payments.paid, { amount })); }
    catch (ex) { toast(ex.message, 'error'); busy(btn, false); }
  });

  /* ---------- live updates: new website bookings + dispatch badge ---------- */
  let since = new Date().toISOString();
  setInterval(async () => {
    if (document.hidden) return;
    try {
      const d = await api('GET', '/api/live?since=' + encodeURIComponent(since));
      since = d.now;
      d.fresh.forEach(ref => toast(fill(T.toast.newBooking, { ref })));
      const link = $('.side__nav a[href="/dispatch"]');
      let badge = $('[data-badge="dispatch"]');
      if (d.awaiting && !badge && link) { badge = document.createElement('b'); badge.className = 'badge'; badge.dataset.badge = 'dispatch'; link.appendChild(badge); }
      if (badge) { if (d.awaiting) badge.textContent = d.awaiting; else badge.remove(); }
    } catch {}
  }, 20000);
})();
