/** live / paused switch that PATCHes { live } right away (data-v2-toggle in v2.js) */
import { useEffect, useState } from 'react';
import { useApp } from '../state.jsx';
import { patch } from '../api.js';

export default function LiveSwitch({ url, checked, on, off }) {
  const { toast } = useApp();
  const [v, setV] = useState(!!checked);
  useEffect(() => setV(!!checked), [checked]);
  async function change(e) {
    const next = e.target.checked; setV(next);
    try { await patch(url, { live: next }); }
    catch (err) { setV(!next); toast(err.message, 'error'); }
  }
  return (
    <label className="switch"><input type="checkbox" checked={v} onChange={change} /><span className="switch__ui"></span>
      {on !== undefined ? <><span className="switch__on">{on}</span><span className="switch__off">{off}</span></> : null}
    </label>
  );
}
