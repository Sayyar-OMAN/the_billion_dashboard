/** pages/overview.ejs + chart tooltip / table toggle from public/js/app.js */
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import Kpi from '../components/Kpi.jsx';
import BookingRow from '../components/BookingRow.jsx';
import { useI18n } from '../i18n.jsx';
import { usePage } from '../state.jsx';

function RevenueChart({ days }) {
  const { t, omr, omr0, date } = useI18n();
  const [asTable, setAsTable] = useState(false);
  const [tip, setTip] = useState(null);
  const chart = useRef(null);
  const max = Math.max(...days.map(d => d.total)) || 1;
  const mag = Math.pow(10, Math.floor(Math.log10(max)));
  const top = [1, 1.5, 2, 2.5, 5, 10].map(m => m * mag).find(v => v >= max * 1.08) || 10 * mag;
  const show = (e, text) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect(), c = chart.current.getBoundingClientRect();
    const bar = el.querySelector('.bars__bar')?.getBoundingClientRect() || r;
    setTip({ text, left: r.left - c.left + r.width / 2, top: bar.top - c.top });
  };
  const hide = () => setTip(null);
  return (
    <div className="card card--chart reveal" style={{ '--d': 1 }}>
      <div className="card__head">
        <div><h2>{t('overview.revenue')}</h2><p className="muted small">{t('overview.revenueSub')}</p></div>
        <button className="btn btn--line btn--sm" type="button" onClick={() => setAsTable(v => !v)}>{asTable ? t('overview.chart') : t('overview.table')}</button>
      </div>
      <div className="bars" ref={chart} role="img" aria-label={t('overview.revenue')} hidden={asTable}>
        <div className="bars__grid">{[1, 0.5, 0].map(f => <span key={f} style={{ '--y': f }}><em className="mono">{omr0(top * f)}</em></span>)}</div>
        <div className="bars__cols">
          {days.map((d, i) => {
            const isToday = i === days.length - 1;
            const label = `${date(d.key + 'T08:00:00Z')} · OMR ${omr(d.total)} · ${d.count} ${t('overview.count').toLowerCase()}`;
            return (
              <div key={d.key} className="bars__col" tabIndex={0} style={{ '--i': i }} data-tip={label}
                onMouseEnter={e => show(e, label)} onFocus={e => show(e, label)} onMouseLeave={hide} onBlur={hide}>
                <span className={'bars__bar' + (isToday ? ' is-today' : '')} style={{ '--h': (d.total / top * 100).toFixed(1) + '%' }}>{isToday ? <b className="mono">{omr0(d.total)}</b> : null}</span>
                <span className="bars__x">{isToday ? t('app.today') : date(d.key + 'T08:00:00Z').split(' ')[0]}</span>
              </div>
            );
          })}
        </div>
        <div className="tip" hidden={!tip} style={tip ? { left: tip.left + 'px', top: tip.top + 'px' } : undefined}>{tip?.text}</div>
      </div>
      <table className="tbl tbl--compact" hidden={!asTable}>
        <thead><tr><th>{t('overview.day')}</th><th className="num">{t('overview.count')}</th><th className="num">{t('overview.total')}</th></tr></thead>
        <tbody>{days.map(d => <tr key={d.key}><td>{date(d.key + 'T08:00:00Z')}</td><td className="num mono">{d.count}</td><td className="num mono">{omr(d.total)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

export default function Overview() {
  const { t, omr0, time } = useI18n();
  const { data } = usePage('/api/overview');
  if (!data) return null;
  const o = data.o;
  const totalCars = o.fleet.reduce((a, f) => a + f.count, 0) || 1;
  return (
    <>
      <section className="kpis">
        <Kpi i={0} ic="list-ordered" label={t('overview.bookingsToday')} value={o.kpi.bookingsToday} delta={o.kpi.bookingsDelta} />
        <Kpi i={1} ic="car" label={t('overview.carsOnRoad')} value={<>{o.kpi.carsOnRoad} <span className="kpi__of">/ {o.kpi.carsTotal}</span></>} />
        <Kpi i={2} ic="users" label={t('overview.driversOnline')} value={<>{o.kpi.driversOnline} <span className="kpi__of">/ {o.kpi.driversTotal}</span></>} />
        <Kpi i={3} ic="wallet" label={t('overview.revenueToday')} value={'OMR ' + omr0(o.kpi.revenueToday)} delta={o.kpi.revenueDelta} />
      </section>

      <section className="grid-ov">
        <RevenueChart days={o.days} />
        <div className="stack">
          <div className="card reveal" style={{ '--d': 2 }}>
            <div className="card__head"><h2>{t('overview.fleet')}</h2><Link className="link small" to="/fleet">{t('nav.fleet')} <Icon name="arrow-right" size={14} className="flip" /></Link></div>
            <div className="seg-bar" role="img" aria-label={o.fleet.map(f => t('carStatus.' + f.status) + ' ' + f.count).join(', ')}>
              {o.fleet.map(f => (f.count ? <span key={f.status} className={`seg-bar__s seg-bar__s--${f.status}`} style={{ '--w': (f.count / totalCars * 100) + '%' }} data-tip={`${t('carStatus.' + f.status)}: ${f.count}`} title={`${t('carStatus.' + f.status)}: ${f.count}`}></span> : null))}
            </div>
            <ul className="legend">
              {o.fleet.map(f => <li key={f.status}><i className={`sw sw--${f.status}`}></i>{t('carStatus.' + f.status)}<strong className="mono">{f.count}</strong></li>)}
            </ul>
          </div>

          <div className="card reveal" style={{ '--d': 3 }}>
            <div className="card__head"><h2>{t('overview.attention')}</h2>{o.attention.length ? <span className="count">{o.attention.length}</span> : null}</div>
            {!o.attention.length ? <p className="empty"><Icon name="circle-check" size={18} />{t('overview.allClear')}</p> : null}
            <ul className="att">
              {o.attention.slice(0, 6).map((a, i) => (
                <li key={i}>
                  {a.kind === 'awaiting' ? <><span className="att__ic att__ic--warn"><Icon name="triangle-alert" size={15} /></span><Link to="/dispatch">{t('overview.attAwaiting', { ref: a.ref, time: time(a.at) })}</Link></>
                    : a.kind === 'docs' ? <><span className="att__ic att__ic--warn"><Icon name="id-card" size={15} /></span><Link to="/drivers">{t('overview.attDocs', { name: a.name, days: (a.note || '').split(':')[1] || '' })}</Link></>
                      : a.kind === 'service' ? <><span className="att__ic"><Icon name="wrench" size={15} /></span><Link to="/fleet">{t('overview.attService', { name: a.name, plate: a.plate })}</Link></>
                        : <><span className="att__ic"><Icon name="receipt" size={15} /></span><Link to="/payments">{t('overview.attPayment', { ref: a.ref })}</Link></>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="card card--flush reveal" style={{ '--d': 4 }}>
        <div className="card__head card__head--pad"><h2>{t('overview.live')}</h2><Link className="link small" to="/bookings?tab=upcoming">{t('overview.all')} <Icon name="arrow-right" size={14} className="flip" /></Link></div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>{t('col.booking')}</th><th>{t('col.service')}</th><th>{t('col.customer')}</th><th>{t('col.pickup')}</th><th>{t('col.driver')}</th><th>{t('col.vehicle')}</th><th>{t('col.status')}</th><th className="num">{t('col.amount')}</th></tr></thead>
            <tbody>{o.live.map(b => <BookingRow key={b.ref} b={b} showDay={false} />)}</tbody>
          </table>
        </div>
      </section>
    </>
  );
}
