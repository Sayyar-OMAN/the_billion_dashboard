import { useI18n } from '../i18n.jsx';

/** <span class="pill pill--{value}"><i></i>{t(kind.value)}</span> */
export default function Pill({ kind, value }) {
  const { t } = useI18n();
  return <span className={`pill pill--${value}`}><i></i>{t(kind + '.' + value)}</span>;
}
