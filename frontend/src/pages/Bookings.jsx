/** pages/bookings.ejs — tabs keep the search, the filter box searches inside the current tab */
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import BookingRow from '../components/BookingRow.jsx';
import { useI18n } from '../i18n.jsx';
import { usePage } from '../state.jsx';
import { enc } from '../api.js';

export default function Bookings() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get('q') || '';
  const tabParam = params.get('tab') || '';
  const { data } = usePage(`/api/bookings?tab=${enc(tabParam)}&q=${enc(q)}`);
  if (!data) return null;
  const { tab, list, counts } = data;
  const submit = e => {
    e.preventDefault();
    const v = e.currentTarget.q.value;
    navigate(`/bookings?tab=${enc(tab)}&q=${enc(v)}`);
  };
  return (
    <>
      <div className="toolbar reveal">
        <nav className="tabs" aria-label="Filter">
          {Object.keys(counts).map(k => (
            <Link key={k} to={`/bookings?tab=${k}${q ? '&q=' + enc(q) : ''}`} className={tab === k ? 'is-on' : ''}>{t('bookings.tabs.' + k)} <span className="mono">{counts[k]}</span></Link>
          ))}
        </nav>
        <form className="filter" onSubmit={submit} key={q}>
          <Icon name="search" size={15} /><input name="q" defaultValue={q} placeholder={t('bookings.filter')} aria-label={t('bookings.filter')} />
        </form>
      </div>
      <p className="muted small count-line">{t('bookings.count', { n: list.length })}</p>
      <section className="card card--flush reveal" style={{ '--d': 1 }}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>{t('col.booking')}</th><th>{t('col.service')}</th><th>{t('col.customer')}</th><th>{t('col.pickup')}</th><th>{t('col.driver')}</th><th>{t('col.vehicle')}</th><th>{t('col.status')}</th><th className="num">{t('col.amount')}</th></tr></thead>
            <tbody>{list.slice(0, 200).map(b => <BookingRow key={b.ref} b={b} showDay />)}</tbody>
          </table>
          {!list.length ? <p className="empty empty--pad">{t('bookings.empty')}</p> : null}
        </div>
      </section>
    </>
  );
}
