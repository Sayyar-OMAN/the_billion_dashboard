import Icon from './Icon.jsx';
import { useI18n } from '../i18n.jsx';

/** partials/kpi.ejs */
export default function Kpi({ i = 0, ic, label, value, delta = null, sub = '' }) {
  const { t } = useI18n();
  return (
    <div className="kpi reveal" style={{ '--d': i }}>
      <p className="kpi__label"><Icon name={ic} size={15} />{label}</p>
      <p className="kpi__value mono">{value}</p>
      {delta !== undefined && delta !== null ? (
        <p className={`delta ${delta >= 0 ? 'delta--up' : 'delta--down'}`}><Icon name={delta >= 0 ? 'arrow-up' : 'arrow-down'} size={12} />{Math.abs(delta)}% <span>{t('overview.vsYesterday')}</span></p>
      ) : sub ? <p className="kpi__sub">{sub}</p> : null}
    </div>
  );
}
