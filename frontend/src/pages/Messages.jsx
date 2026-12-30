/** pages/messages.ejs + handled switch (v2.js) */
import Icon from '../components/Icon.jsx';
import Kpi from '../components/Kpi.jsx';
import { useI18n } from '../i18n.jsx';
import { useApp, usePage } from '../state.jsx';
import { patch, enc } from '../api.js';
import { useEffect, useState } from 'react';

export default function Messages() {
  const { t, date, time, initials } = useI18n();
  // a tag is a key from the website form ("chauffeur") or an English word from the apps ("Password reset")
  const tagLabel = i => { const k = 'v2.messages.tags.' + String(i).toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, ''); const v = t(k); return v === k ? i : v; };
  const { toast, refreshBadges } = useApp();
  const { data } = usePage('/api/messages');
  const [done, setDone] = useState({}); // id → done, changed here without reloading the page
  useEffect(() => setDone({}), [data]);
  if (!data) return null;
  const list = data.m.list.map(x => (x.id in done ? { ...x, done: done[x.id] } : x));
  const open = list.filter(x => !x.done).length;

  async function toggle(x, v) {
    setDone(s => ({ ...s, [x.id]: v }));
    try { await patch('/api/messages/' + enc(x.id), { done: v }); refreshBadges(); }
    catch (e) { setDone(s => ({ ...s, [x.id]: !v })); toast(e.message, 'error'); }
  }

  return (
    <>
      <section className="kpis kpis--3">
        <Kpi i={0} ic="send" label={t('v2.messages.total')} value={list.length} />
        <Kpi i={1} ic="bell" label={t('v2.messages.open')} value={open} />
        <Kpi i={2} ic="circle-check" label={t('v2.messages.done')} value={list.length - open} />
      </section>
      <section className="card card--flush reveal" style={{ '--d': 2 }}>
        <div className="card__head card__head--pad"><h2>{t('v2.messages.title')}</h2><p className="muted small">{t('v2.messages.sub')}</p></div>
        {!list.length ? <p className="empty">{t('v2.messages.empty')}</p> : null}
        <div className="inbox">
          {list.map(x => (
            <article key={x.id} className={'msg' + (x.done ? ' is-done' : '')}>
              <div className="msg__head">
                <span className="who"><span className="avatar avatar--sm">{initials(x.name)}</span><span><strong>{x.name}</strong><small dir="ltr">{x.mobile}{x.email ? ' · ' + x.email : ''}</small></span></span>
                <span className="small muted">{x.createdAt ? date(x.createdAt) + ', ' + time(x.createdAt) : ''}</span>
              </div>
              {x.interests && x.interests.length ? <p className="msg__tags">{x.interests.map((i, k) => <span key={k} className="tag">{tagLabel(i)}</span>)}</p> : null}
              <p className="msg__body">{x.message}</p>
              <div className="msg__foot">
                <a className="btn btn--line btn--sm" href={'tel:' + String(x.mobile || '').replace(/\s/g, '')}><Icon name="phone" size={14} />{t('drawer.call')}</a>
                {x.email ? <a className="btn btn--line btn--sm" href={'mailto:' + x.email}><Icon name="send" size={14} />{t('v2.messages.reply')}</a> : null}
                <label className="switch"><input type="checkbox" checked={!!x.done} onChange={e => toggle(x, e.target.checked)} /><span className="switch__ui"></span><span className="switch__on">{t('v2.messages.handled')}</span><span className="switch__off">{t('v2.messages.markHandled')}</span></label>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
