import { useApp } from '../state.jsx';

const OK = <svg className="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></svg>;
const ERR = <svg className="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="m15 9-6 6M9 9l6 6" /></svg>;

/** bottom corner toasts (4.2 s, then fade out) */
export default function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map(x => (
        <div key={x.id} className={'toast' + (x.kind === 'error' ? ' toast--error' : '') + (x.out ? ' is-out' : '')}>
          {x.kind === 'error' ? ERR : OK}<span>{x.msg}</span>
        </div>
      ))}
    </div>
  );
}
