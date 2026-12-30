import { ICONS } from '../lib/icons.js';

/** Lucide icon, same markup as icon() in lib/icons.js */
export default function Icon({ name, size = 18, className = '' }) {
  const body = ICONS[name];
  if (!body) return null;
  return (
    <svg className={className ? 'ic ' + className : 'ic'} xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: body }} />
  );
}
