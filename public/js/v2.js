/* The Billion Control v2 — routes, promotions and business accounts */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  async function api(method, url, body) {
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    if (res.status === 401) { location.href = '/login'; throw new Error('signed out'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.error || 'Something went wrong');
    return data;
  }
  const toast = (msg, err) => {
    const box = $('[data-toasts]'); if (!box) return;
    const el = document.createElement('div'); el.className = 'toast' + (err ? ' toast--error' : '');
    el.innerHTML = '<span></span>'; el.firstChild.textContent = msg; box.appendChild(el);
    setTimeout(() => { el.classList.add('is-out'); setTimeout(() => el.remove(), 400); }, 4200);
  };

  // add forms
  $$('[data-v2-form]').forEach(form => form.addEventListener('submit', async e => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(form).entries());
    const btn = $('button[type="submit"]', form); btn.classList.add('is-busy');
    try {
      await api('POST', form.dataset.v2Form, body);
      try { sessionStorage.setItem('tb_toast', form.dataset.done || 'Saved'); } catch {}
      location.reload();
    } catch (err) { toast(err.message, true); btn.classList.remove('is-busy'); }
  }));

  // live / paused switches
  $$('[data-v2-toggle]').forEach(inp => inp.addEventListener('change', async () => {
    try { await api('PATCH', inp.dataset.v2Toggle, { live: inp.checked }); }
    catch (err) { inp.checked = !inp.checked; toast(err.message, true); }
  }));

  // routes: fill class prices from distance × per-km rate
  const km = $('[data-km]');
  km?.addEventListener('input', () => {
    const k = +km.value || 0;
    $$('[data-perkm]').forEach(i => { if (!i.dataset.touched) i.value = k ? Math.ceil(k * +i.dataset.perkm) : ''; });
    const h = $('input[name="hours"]'); if (h && !h.dataset.touched) h.value = k ? (Math.round((k / 95) * 10) / 10) : '';
  });
  $$('[data-perkm], input[name="hours"]').forEach(i => i.addEventListener('input', () => (i.dataset.touched = '1')));
})();

/* ---------- v2: car photos, edit car / driver, messages, password ---------- */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  async function api(method, url, body) {
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    if (res.status === 401) { location.href = '/login'; throw new Error('signed out'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.error || (res.status === 413 ? 'The photo is too large' : 'Something went wrong'));
    return data;
  }
  const done = msg => { try { sessionStorage.setItem('tb_toast', msg || '✓'); } catch {} location.reload(); };
  const showErr = (form, msg) => { const e = $('[data-error]', form); if (e) { e.textContent = msg; e.hidden = false; } else alert(msg); };

  // resize in the browser: longest side 1600 px, JPEG 85 %
  const readPhoto = file => new Promise((resolve, reject) => {
    if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Please choose a JPG, PNG or WebP photo'));
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This file could not be read as a photo')); };
    img.src = url;
  });

  const input = $('[data-photo-input]');
  let onPicked = null;
  input?.addEventListener('change', async () => {
    const f = input.files[0]; input.value = '';
    if (!f || !onPicked) return;
    try { onPicked(await readPhoto(f)); } catch (e) { alert(e.message); }
  });
  const pick = cb => { onPicked = cb; input.click(); };

  // photo box inside the add / edit car dialogs
  $$('[data-car-form]').forEach(form => {
    const prev = $('[data-photo-preview]', form), empty = $('[data-photo-empty]', form);
    form._photo = null;
    form._setPreview = src => { prev.src = src || ''; prev.hidden = !src; empty.hidden = !!src; };
    $('[data-photo-pick]', form).addEventListener('click', () => pick(data => { form._photo = data; form._setPreview(data); }));
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(form).entries());
      if (!body.model?.trim() || !body.plate?.trim()) return showErr(form, 'Model and plate are required');
      if (form._photo) body.photo = form._photo;
      const btn = $('[type="submit"]', form); btn.classList.add('is-busy');
      try {
        if (form.dataset.carForm === 'new') await api('POST', '/api/cars', body);
        else { const id = body.id; delete body.id; await api('PATCH', '/api/cars/' + id, body); }
        done('✓ ' + body.model);
      } catch (err) { showErr(form, err.message); btn.classList.remove('is-busy'); }
    });
  });

  // edit car
  $$('[data-edit-car]').forEach(b => b.addEventListener('click', () => {
    const c = JSON.parse(b.dataset.editCar), dlg = $('[data-dialog="edit-car"]'), form = $('form', dlg);
    form.reset(); form._photo = null; $('[data-error]', form).hidden = true;
    for (const [k, v] of Object.entries(c)) if (form.elements[k]) form.elements[k].value = v ?? '';
    form._setPreview(c.photo);
    dlg.showModal();
  }));

  // change photo straight from a car card
  $$('[data-car-photo]').forEach(b => b.addEventListener('click', () => pick(async data => {
    b.classList.add('is-busy');
    try { await api('PATCH', '/api/cars/' + b.dataset.carPhoto, { photo: data }); done('✓'); }
    catch (e) { alert(e.message); b.classList.remove('is-busy'); }
  })));

  // edit driver (car, status, documents, PIN)
  $$('[data-edit-driver]').forEach(b => b.addEventListener('click', () => {
    const d = JSON.parse(b.dataset.editDriver), dlg = $('[data-dialog="edit-driver"]'), form = $('form', dlg);
    form.reset(); $('[data-error]', form).hidden = true;
    for (const [k, v] of Object.entries(d)) if (form.elements[k]) form.elements[k].value = v ?? '';
    if (d.status === 'on_trip') form.elements.status.disabled = true; else form.elements.status.disabled = false;
    dlg.showModal();
  }));
  $('[data-driver-form]')?.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.target, body = Object.fromEntries(new FormData(form).entries());
    const id = body.id; delete body.id;
    if (!body.pin) delete body.pin;
    const btn = $('[type="submit"]', form); btn.classList.add('is-busy');
    try { await api('PATCH', '/api/drivers/' + id, body); done('✓ ' + body.name); }
    catch (err) { showErr(form, err.message); btn.classList.remove('is-busy'); }
  });

  // messages handled / open
  $$('[data-msg-done]').forEach(inp => inp.addEventListener('change', async () => {
    try { await api('PATCH', '/api/messages/' + inp.dataset.msgDone, { done: inp.checked }); inp.closest('.msg')?.classList.toggle('is-done', inp.checked); }
    catch (e) { inp.checked = !inp.checked; alert(e.message); }
  }));

  // change password
  $('[data-password-form]')?.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.target, btn = $('[type="submit"]', form);
    btn.classList.add('is-busy');
    try { await api('POST', '/api/settings/password', Object.fromEntries(new FormData(form).entries())); form.reset(); done('✓'); }
    catch (err) { showErr(form, err.message); btn.classList.remove('is-busy'); }
  });
})();

/* driver documents: approve / reject */
(() => {
  document.querySelectorAll('[data-doc-review]').forEach(b => b.addEventListener('click', async () => {
    const x = JSON.parse(b.dataset.docReview);
    b.classList.add('is-busy');
    const res = await fetch(`/api/drivers/${x.id}/documents/${x.type}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ status: x.status }) });
    if (res.ok) location.reload(); else { b.classList.remove('is-busy'); alert((await res.json().catch(() => ({}))).error || 'Something went wrong'); }
  }));
})();

/* passenger app: temporary password (after a forgot-password request) */
(() => {
  document.querySelectorAll('[data-temp-pw]').forEach(b => b.addEventListener('click', async () => {
    const pw = prompt((document.documentElement.lang === 'ar' ? 'كلمة مرور مؤقتة جديدة لـ ' : 'New temporary password for ') + b.dataset.name + ' (8+):');
    if (!pw) return;
    const res = await fetch(`/api/customers/${b.dataset.tempPw}/password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ password: pw }) });
    const j = await res.json().catch(() => ({}));
    alert(res.ok ? (document.documentElement.lang === 'ar' ? 'تم تعيين كلمة المرور المؤقتة' : 'Temporary password set') : (j.error || 'Something went wrong'));
  }));
})();
(() => {
  document.querySelectorAll('[data-verify]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm(document.documentElement.lang === 'ar' ? 'هل تأكدت من هوية صاحب الرقم؟ ستظهر حجوزاته السابقة في التطبيق.' : 'Have you confirmed this person owns the mobile number? Their earlier bookings will show in the app.')) return;
    const res = await fetch(`/api/customers/${b.dataset.verify}/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: '{}' });
    if (res.ok) location.reload();
  }));
})();
