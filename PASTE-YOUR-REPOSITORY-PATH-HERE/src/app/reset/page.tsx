'use client';
import Link from 'next/link';
import { useState } from 'react';
import { phoneOk } from '@/lib/app';
import { Top } from '@/components/ui';
import { SITE } from '@/lib/site';
export default function Reset() {
  const [f, setF] = useState({ phone: '', code: '', pin: '' }); const [err, setErr] = useState(''); const [next, setNext] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!phoneOk(f.phone) || !f.code.trim() || !/^\d{6}$/.test(f.pin)) return setErr('Check phone, recovery code and a new 6-number PIN');
    setBusy(true);
    try { const r = await fetch('/api/recover', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) }); const j = await r.json(); setBusy(false); if (!r.ok) return setErr(j.error); setNext(j.code); }
    catch { setBusy(false); setErr('Cannot reach the server. Check your internet or call customer care.'); }
  };
  return <><Top /><div className="wrap" style={{ paddingTop: 16 }}><h2>Reset my PIN</h2>
    {next ? <div className="ok"><div className="big">✅</div><p>PIN changed. Your NEW recovery code (save it, it is shown once):</p><div className="code">{next}</div><Link className="btn" href="/join?login=1">Log in</Link></div> : <>
      <label className="f">Phone number</label><input className="in" inputMode="numeric" maxLength={11} value={f.phone} onChange={e => setF({ ...f, phone: e.target.value.replace(/\D/g, '') })} />
      <label className="f">Recovery code (from sign-up)</label><input className="in" placeholder="ABCDE-FGHJK" value={f.code} onChange={e => setF({ ...f, code: e.target.value.toUpperCase() })} />
      <label className="f">New 6-number PIN</label><input className="in" type="password" inputMode="numeric" maxLength={6} value={f.pin} onChange={e => setF({ ...f, pin: e.target.value.replace(/\D/g, '') })} />
      <p className="err">{err}</p><button className="btn" disabled={busy} onClick={go}>Reset PIN</button>
      <p className="note">No recovery code? Call {SITE.phones[0]} — customer care will verify you and give a temporary PIN.</p></>}</div></>;
}
