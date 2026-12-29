'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { sb } from '@/lib/sb';
import { findArea, home, phoneOk, useMe } from '@/lib/app';
import { useCity } from '@/lib/city';
import { LG, setLang, useT } from '@/lib/i18n';
import AreaInput from '@/components/AreaInput';
import { Top } from '@/components/ui';
const friendly = (m: string) => /registered|already/i.test(m) ? 'This phone number already has an account. Tap "I already have an account".' : /database error/i.test(m) ? 'Setup problem on our side (database). Please tell the admin to open the /status page.' : /rate limit|too many/i.test(m) ? 'Too many tries. Please wait a few minutes and try again.' : /fetch|network/i.test(m) ? 'Cannot reach the server. Check your internet. If it keeps happening, the site is not connected to its database (admin: open /status).' : /password/i.test(m) ? 'PIN must be exactly 6 numbers.' : m;
function Join() {
  const { t, l } = useT(); const r = useRouter(); const sp = useSearchParams(); const me = useMe(); const { cities, city, areas, setCity } = useCity();
  const [login, setLogin] = useState(sp.get('login') === '1'); const [s, setS] = useState(1); const [role, setRole] = useState('customer');
  const [f, setF] = useState({ name: '', phone: '', pin: '', shop: '', kind: 'kitchen', area: '' });
  const [pos, setPos] = useState<[number, number] | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [hold, setHold] = useState(false); const [rc, setRc] = useState(''); const [rcErr, setRcErr] = useState('');
  useEffect(() => { if (me && !hold) r.replace(home(me.role)); }, [me, r, hold]);
  const set = (k: string, v: string) => { setF({ ...f, [k]: v }); setErr(''); };
  const go = async () => {
    if (!phoneOk(f.phone)) return setErr(t('e2'));
    if (!/^\d{6}$/.test(f.pin)) return setErr(t('pinE'));
    if (!login && f.name.trim().length < 2) return setErr(t('e1'));
    setBusy(true); if (!login) setHold(true); const email = f.phone + '@niajachow.app';
    if (login) { const { error } = await sb.auth.signInWithPassword({ email, password: f.pin }); if (error) setErr(/fetch|network/i.test(error.message) ? friendly(error.message) : t('bad')); }
    else {
      const c = pos || findArea(areas, f.area) || (city ? [city.lat, city.lng] : [7.39, 3.91]);
      const { error } = await sb.auth.signUp({ email, password: f.pin, options: { data: { role, name: f.name.trim(), phone: f.phone, lang: l, area: f.area, shop: f.shop, kind: f.kind, city: city?.id, lat: c[0], lng: c[1] } } });
      if (error) { setErr(friendly(error.message)); setHold(false); }
      else { try { const { data: { session } } = await sb.auth.getSession(); const res = await fetch('/api/recovery', { method: 'POST', headers: { Authorization: 'Bearer ' + session?.access_token } }); const j = await res.json(); if (j.code) setRc(j.code); else { setRcErr(j.error || 'Recovery service is not set up'); setRc('NONE'); } } catch { setRcErr('Recovery service not reachable'); setRc('NONE'); } }
    }
    setBusy(false);
  };
  const fld = (k: keyof typeof f, lab: string, ph = '', extra: object = {}) => <><label className="f">{lab}</label><input className="in" value={f[k]} placeholder={ph} onChange={e => set(k, e.target.value)} {...extra} /></>;
  const roles: [string, string, string][] = [['customer', '🍛', 'r1'], ['vendor', '🍲', 'r2'], ['rider', '🏍️', 'r3']];
  if (rc) return <><Top /><div className="wrap ok" style={{ paddingTop: 20 }}>{rc === 'NONE' ? <><div className="big">⚠️</div><h2>Account created</h2><p className="err">We could not create your recovery code ({rcErr}). You can still use the app. You can create a code later in Profile → PIN &amp; recovery code, or call customer care if you forget your PIN.</p></> : <><div className="big">🔐</div><h2>Save your recovery code</h2><p>If you forget your PIN, this code lets you reset it for free. It is shown only once — take a screenshot or write it down.</p><div className="code">{rc}</div></>}<button className="btn" onClick={() => setHold(false)}>{rc === 'NONE' ? 'Continue' : 'I have saved it'}</button></div></>;
  return <><Top /><div className="wrap" style={{ paddingTop: 16 }}>
    {login ? <><h2>{t('lgin')}</h2>{fld('phone', t('ph'), '08012345678', { inputMode: 'numeric', maxLength: 11 })}{fld('pin', 'PIN', '••••••', { type: 'password', inputMode: 'numeric', maxLength: 6 })}<p className="err">{err}</p>
      <button className="btn" disabled={busy} onClick={go}>{t('lgin')}</button><br /><button className="btn ghost" onClick={() => { setLogin(false); setErr(''); }}>{t('nw')}</button><p className="note"><Link href="/reset">Forgot PIN?</Link></p></>
    : <><div className="dots">{[1, 2, 3].map(i => <i key={i} className={i <= s ? 'on' : ''} />)}</div>
      {s === 1 && <><h2>{t('w1')}</h2>{LG.map(([k, n]) => <button key={k} className={'pay ' + (k === l ? 'on' : '')} onClick={() => setLang(k)}><b>{n}</b></button>)}<button className="btn" onClick={() => setS(2)}>{t('nx')}</button></>}
      {s === 2 && <><h2>{t('w2')}</h2>{roles.map(([k, e, n]) => <button key={k} className="pay" onClick={() => { setRole(k); setS(3); }}><span>{e}</span><div><b>{t(n)}</b></div></button>)}</>}
      {s === 3 && <><h2>{t(roles.find(x => x[0] === role)![2])}</h2>{fld('name', t('nm'), t('nmP'))}{role === 'vendor' && fld('shop', t('w3'), 'e.g. Mama T Kitchen')}{fld('phone', t('ph'), '08012345678', { inputMode: 'numeric', maxLength: 11 })}
        {cities.length > 1 && <><label className="f">City</label><select className="in" value={city?.id || ''} onChange={e => setCity(e.target.value)}>{cities.map(c => <option key={c.id} value={c.id}>{c.name}, {c.state}</option>)}</select></>}
        <label className="f">{t('w5')}</label><AreaInput areas={areas} value={f.area} onChange={a => set('area', a)} placeholder={areas[0]?.name + '…'} />
        {role === 'vendor' && <><label className="f">Type</label><select className="in" value={f.kind} onChange={e => set('kind', e.target.value)}><option value="kitchen">🍲 Kitchen / restaurant</option><option value="bakery">🥖 Bakery</option><option value="grill">🔥 Street food &amp; grills</option></select></>}
        {role === 'rider' && <p className="note">🏍️ After sign-up you will add your NIN, bike number and guarantor.</p>}
        {role === 'vendor' && <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => navigator.geolocation.getCurrentPosition(p => setPos([p.coords.latitude, p.coords.longitude]), () => setErr('Please allow location'))}>{pos ? '✅ ' : ''}{t('gps')} (shop)</button>}
        {fld('pin', t('pin'), '••••••', { type: 'password', inputMode: 'numeric', maxLength: 6 })}<p className="err">{err}</p>
        {role !== 'customer' && <p className="note">{t('ap')}</p>}
        <button className="btn" disabled={busy} onClick={go}>{t('nx')}</button><br /><button className="btn ghost" onClick={() => { setLogin(true); setErr(''); }}>{t('have')}</button></>}</>}
  </div></>;
}
export default function Page() { return <Suspense><Join /></Suspense>; }
