'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { sb } from '@/lib/sb';
import { useMe } from '@/lib/app';
import { useFavs } from '@/lib/favs';
import { LangBar, Out, Top } from '@/components/ui';
import PhotoPick from '@/components/PhotoPick';
export default function Profile() {
  const me = useMe(); const { favs } = useFavs();
  const [sec, setSec] = useState(''); const [name, setName] = useState(''); const [addrs, setAddrs] = useState<any[]>([]); const [na, setNa] = useState({ label: '', address: '' }); const [pos, setPos] = useState<[number, number] | null>(null);
  const [pin, setPin] = useState(''); const [rc, setRc] = useState(''); const [ks, setKs] = useState<any[]>([]); const [msg, setMsg] = useState(''); const [av, setAv] = useState<string | null>(null);
  useEffect(() => { if (me) setName(me.name); }, [me]);
  const load = async () => { if (!me) return; setAddrs((await sb.from('addresses').select('*').eq('user_id', me.id).order('created_at')).data || []); };
  useEffect(() => { load(); }, [me?.id]); // eslint-disable-line
  useEffect(() => { sb.rpc('kitchens').then(({ data }) => setKs(data || [])); }, []);
  const row = (k: string, e: string, label: string, badge?: string) => <button className="prow" onClick={() => setSec(sec === k ? '' : k)}><span>{e} {label}</span><span>{badge && <b className="badge">{badge}</b>} {sec === k ? '⌃' : '›'}</span></button>;
  const lnk = (href: string, e: string, label: string) => <Link className="prow" href={href}><span>{e} {label}</span><span>›</span></Link>;
  return <><Top /><div className="wrap" style={{ paddingTop: 16 }}>
    <div className="ok">{me ? <PhotoPick uid={me.id} kind="avatar" label="Change photo" url={av ?? me.avatar_url} onDone={async u => { await sb.from('profiles').update({ avatar_url: u }).eq('id', me.id); setAv(u); }} /> : <div className="big">👤</div>}
      <h2 style={{ margin: '4px 0' }}>{me ? me.name : 'Welcome'}</h2>{me && <small>{me.role} · {me.phone}</small>}</div>
    {!me && <div style={{ display: 'flex', gap: 8, margin: '12px 0' }}><Link className="btn alt" href="/join">Join (free)</Link><Link className="btn ghost" href="/join?login=1">Log in</Link></div>}
    {me && <><h2>Personal</h2>
      {row('details', '👤', 'Profile details')}{sec === 'details' && <div className="sum"><label className="f">Name</label><input className="in" value={name} onChange={e => setName(e.target.value)} /><br /><br /><button className="btn" onClick={async () => { const { error } = await sb.from('profiles').update({ name: name.trim() }).eq('id', me.id); setMsg(error ? error.message : '✅ Saved'); }}>Save</button><p className="note">{msg}</p></div>}
      {row('addr', '📍', 'Saved addresses', String(addrs.length))}{sec === 'addr' && <div className="sum">{addrs.map(a => <div className="line" key={a.id}><div><b>{a.label}</b><br /><small>{a.address}</small></div><button className="mini o" onClick={async () => { await sb.from('addresses').delete().eq('id', a.id); load(); }}>🗑</button></div>)}
        <input className="in" placeholder="Name (e.g. Home, Work)" value={na.label} onChange={e => setNa({ ...na, label: e.target.value })} /><input className="in" style={{ marginTop: 8 }} placeholder="Street, house number, landmark" value={na.address} onChange={e => setNa({ ...na, address: e.target.value })} />
        <button className="btn ghost" style={{ marginTop: 8 }} onClick={() => navigator.geolocation.getCurrentPosition(p => setPos([p.coords.latitude, p.coords.longitude]), () => setMsg('Please allow location'))}>{pos ? '✅ ' : ''}📍 Use my location for this address</button>
        <br /><button className="btn" onClick={async () => { if (na.label.trim().length < 2 || na.address.trim().length < 6) return setMsg('Please fill both boxes'); await sb.from('addresses').insert({ user_id: me.id, label: na.label.trim(), address: na.address.trim(), lat: pos?.[0] ?? null, lng: pos?.[1] ?? null }); setNa({ label: '', address: '' }); setPos(null); setMsg(''); load(); }}>Save address</button><p className="err">{msg}</p></div>}
      {row('favs', '❤️', 'Favourite kitchens', String(favs.length))}{sec === 'favs' && <div className="sum">{ks.filter(k => favs.includes(k.id)).map(k => <Link key={k.id} className="trow" href={`/kitchen/${k.id}`}><b>{k.shop_name}</b><span>{k.rating ? `⭐ ${k.rating}` : 'New'}</span></Link>)}{!favs.length && <p className="note">Tap the heart on a kitchen to save it here.</p>}</div>}
      {lnk('/activity', '🧾', 'Order history & reports')}
      {me.role !== 'customer' && lnk('/' + me.role, '🛠️', 'My dashboard')}
      <button className="prow" onClick={() => setSec(sec === 'wallet' ? '' : 'wallet')}><span>👛 Wallet</span><span><b className="badge">Soon</b></span></button>{sec === 'wallet' && <p className="note">Online payment and wallet are coming after launch.</p>}
      {row('sec', '🔐', 'PIN & recovery code')}{sec === 'sec' && <div className="sum"><label className="f">New 6-number PIN</label><input className="in" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} /><br /><br />
        <button className="btn" onClick={async () => { if (!/^\d{6}$/.test(pin)) return setMsg('PIN must be 6 numbers'); const { error } = await sb.auth.updateUser({ password: pin }); setMsg(error ? error.message : '✅ PIN changed'); setPin(''); }}>Change PIN</button>
        <button className="btn ghost" style={{ marginTop: 8 }} onClick={async () => { const { data: { session } } = await sb.auth.getSession(); try { const res = await fetch('/api/recovery', { method: 'POST', headers: { Authorization: 'Bearer ' + session?.access_token } }); const j = await res.json(); if (j.code) { setRc(j.code); setMsg(''); } else setMsg(j.error || 'Could not create a code'); } catch { setMsg('Server not reachable'); } }}>Create a new recovery code</button>
        {rc && <><div className="code">{rc}</div><p className="note">Take a screenshot. This replaces your old code.</p></>}<p className="note">{msg}</p></div>}</>}
    <h2>More</h2>
    {row('lang', '🌍', 'Language')}{sec === 'lang' && <LangBar />}
    {lnk('/help', '❓', 'FAQs & get help')}{lnk('/terms', '📄', 'Terms & Conditions')}{lnk('/privacy', '🔒', 'Privacy Policy')}
    <p className="note" style={{ margin: '14px 0' }}>NiajaChow v1.0 · Powered by Bolgreen</p>
    {me && <Out />}</div></>;
}
