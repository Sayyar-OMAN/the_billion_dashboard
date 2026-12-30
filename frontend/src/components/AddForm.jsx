/** "add" forms of Routes / Promotions / Accounts (data-v2-form in v2.js): POST the fields, toast "Saved", fresh form */
import { useState } from 'react';
import { useI18n } from '../i18n.jsx';
import { useApp } from '../state.jsx';
import { post } from '../api.js';
import { formData } from './Dialogs.jsx';

export default function AddForm({ url, className = 'form-grid form-grid--4', children }) {
  const { t } = useI18n();
  const { toast, reloadWith } = useApp();
  const [key, setKey] = useState(0);
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try { await post(url, formData(e.currentTarget)); setKey(k => k + 1); reloadWith(t('v2.saved')); }
    catch (err) { toast(err.message, 'error'); }
    setBusy(false);
  }
  return <form key={key} className={className} noValidate onSubmit={submit}>{typeof children === 'function' ? children(busy) : children}</form>;
}
