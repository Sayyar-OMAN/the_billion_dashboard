/**
 * Edit / delete dialog of Routes / Promotions / Accounts (same modal as the Fleet car edit):
 * PUT the form fields to url, or DELETE url after the yes / no confirm box. Errors show in the dialog.
 */
import { useState } from 'react';
import Icon from './Icon.jsx';
import { Modal, ModalHead, FormError, formData, validate } from './Dialogs.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp } from '../state.jsx';
import { put, del } from '../api.js';

export default function EditDialog({ title, url, onClose, confirmDelete, canDelete = true, note, children }) {
  const { t } = useI18n();
  const { confirm, reloadWith } = useApp();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!validate(e.currentTarget)) return;
    setBusy('save'); setErr('');
    try { await put(url, formData(e.currentTarget)); onClose(); reloadWith(t('v2.saved')); }
    catch (ex) { setErr(ex.message); setBusy(''); }
  }
  async function remove() {
    if (!(await confirm(confirmDelete))) return;
    setBusy('delete'); setErr('');
    try { await del(url); onClose(); reloadWith(t('v2.edit.deleted')); }
    catch (ex) { setErr(ex.message); setBusy(''); }
  }
  return (
    <Modal open onClose={onClose}>
      <form className="modal__card" noValidate onSubmit={submit}>
        <ModalHead title={title} onClose={onClose} />
        <div className="form-grid">{children}</div>
        {note ? <p className="muted small">{note}</p> : null}
        <FormError msg={err} />
        <div className="modal__foot">
          <button className={'btn btn--danger' + (busy === 'delete' ? ' is-busy' : '')} type="button" style={{ marginInlineEnd: 'auto' }} disabled={!canDelete || !!busy} onClick={remove}>
            <Icon name="trash-2" size={15} /><span>{t('v2.edit.delete')}</span>
          </button>
          <button className="btn btn--line" type="button" onClick={onClose}>{t('common.cancel')}</button>
          <button className={'btn btn--ink' + (busy === 'save' ? ' is-busy' : '')} type="submit" disabled={busy === 'delete'}>{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  );
}

/** the edit button at the end of a table row (same icon as the Fleet car edit) */
export function EditButton({ onClick }) {
  const { t } = useI18n();
  return <button className="iconbtn" type="button" onClick={onClick} aria-label={t('v2.edit.edit')} title={t('v2.edit.edit')}><Icon name="sliders-horizontal" size={16} /></button>;
}
