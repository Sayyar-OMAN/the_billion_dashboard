/** pages/404.ejs */
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n.jsx';

export default function NotFound() {
  const { t } = useI18n();
  return <section className="card empty-page"><p className="mono big">404</p><h2>{t('notFound.title')}</h2><Link className="btn btn--ink" to="/">{t('notFound.back')}</Link></section>;
}
