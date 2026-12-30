/** partials/booking-row.ejs — the click / Enter that opens the drawer is handled once in Layout (tr[data-ref]) */
import Pill from './Pill.jsx';
import { useI18n } from '../i18n.jsx';

export default function BookingRow({ b, showDay }) {
  const { day, time, omr, shortName, serviceLabel } = useI18n();
  return (
    <tr data-ref={b.ref} tabIndex={0} className="row-link">
      <td className="mono">{b.ref}{b.source === 'website' ? <> <span className="src" title="Website">web</span></> : null}</td>
      <td>{serviceLabel(b)}</td>
      <td>{b.customer ? b.customer.name : '—'}</td>
      <td className="nowrap">{showDay ? <>{day(b.pickupAt)} </> : null}<span className="mono">{time(b.pickupAt)}</span></td>
      <td>{b.driver ? shortName(b.driver.name) : '—'}</td>
      <td>{b.vehicle || '—'}</td>
      <td><Pill kind="status" value={b.status} /></td>
      <td className="num mono">{omr(b.amount)}</td>
    </tr>
  );
}
