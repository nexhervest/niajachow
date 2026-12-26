'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/sb';
import { naira, useMe, usePoll } from '@/lib/app';
import { LangBar, Out, Top } from '@/components/ui';
import ReportBox from '@/components/ReportBox';
import PhotoPick from '@/components/PhotoPick';
import { useRing } from '@/lib/ring';
import Link from 'next/link';
export default function Rider() {
  const me = useMe('rider');
  const [on, setOn] = useState(false); const [os, setOs] = useState<any[]>([]); const [w, setW] = useState<any>(null); const [acct, setAcct] = useState<Record<string, string>>({}); const [msg, setMsg] = useState('');
  const [kyc, setKyc] = useState<any>(undefined); const [k, setK] = useState({ name: '', nin: '', plate: '', gname: '', gphone: '', ok: false });
  const load = async () => {
    if (!me) return;
    setKyc((await sb.from('rider_kyc').select('status,note,nin_fee').eq('rider_id', me.id).maybeSingle()).data);
    if (!me.approved) return;
    setOs((await sb.from('orders').select('*, vendors(shop_name,lat,lng,city_id)').in('status', ['ready', 'picked']).order('created_at')).data || []); setW((await sb.rpc('rider_wallet')).data);
    setAcct(Object.fromEntries(((await sb.from('settings').select('*')).data || []).map((x: any) => [x.key, x.value])));
  };
  usePoll(load, 8000, [me?.id, me?.approved]);
  const [av, setAv] = useState<string | null>(null);
  const { on: ringOn, enable } = useRing(on && os.some(o => o.status === 'ready' && !o.rider_id) && !(w && w.owed >= w.limit));
  const avatarBox = me ? <PhotoPick uid={me.id} kind="avatar" label="Profile picture" url={av ?? me.avatar_url} onDone={async u => { await sb.from('profiles').update({ avatar_url: u }).eq('id', me.id); setAv(u); }} /> : null;
  useEffect(() => {
    if (!on || !me) return; let last = 0;
    const id = navigator.geolocation.watchPosition(p => { if (Date.now() - last < 8000) return; last = Date.now(); sb.from('rider_locations').upsert({ rider_id: me.id, lat: p.coords.latitude, lng: p.coords.longitude, updated_at: new Date().toISOString() }).then(() => { }); }, () => { setMsg('Please allow location so customers can track you'); setOn(false); }, { enableHighAccuracy: true });
    return () => navigator.geolocation.clearWatch(id);
  }, [on, me]);
  const st = async (id: string, s: string) => { const { error } = await sb.rpc('set_status', { p_order: id, p_status: s }); setMsg(error ? error.message : ''); load(); };
  const paid = async () => { const { error } = await sb.rpc('report_payment'); setMsg(error ? error.message : 'Sent. Admin will confirm.'); load(); };
  const submit = async () => { const { error } = await sb.rpc('submit_kyc', { p_name: k.name, p_nin: k.nin, p_plate: k.plate, p_gname: k.gname, p_gphone: k.gphone, p_consent: k.ok }); setMsg(error ? error.message : ''); load(); };
  if (!me) return <><Top /><p className="empty">…</p></>;
  if (!me.approved) return <><Top /><div className="wrap" style={{ paddingTop: 12 }}><LangBar /><h2>🏍️ {me.name}</h2>{avatarBox}
    {kyc === undefined ? <p className="empty">…</p> : kyc?.status === 'submitted' ? <p className="note"><b>⏳ Thank you! We are checking your details and will call you. (Usually within 24 hours)</b></p> : <>
      {kyc?.status === 'rejected' && <p className="err">Not approved: {kyc.note || 'please check your details and try again'}</p>}
      <h2>Rider verification</h2><p className="note">Your NIN, bike number and guarantor are private. Customers never see them.</p>
      <label className="f">Full name exactly as on your NIN</label><input className="in" value={k.name} onChange={e => setK({ ...k, name: e.target.value })} />
      <label className="f">NIN (11 numbers)</label><input className="in" inputMode="numeric" maxLength={11} value={k.nin} onChange={e => setK({ ...k, nin: e.target.value.replace(/\D/g, '') })} />
      <label className="f">Bike / motorcycle registration number</label><input className="in" placeholder="e.g. IBD 123 AB" value={k.plate} onChange={e => setK({ ...k, plate: e.target.value })} />
      <label className="f">Guarantor full name</label><input className="in" value={k.gname} onChange={e => setK({ ...k, gname: e.target.value })} />
      <label className="f">Guarantor phone number</label><input className="in" inputMode="numeric" maxLength={11} value={k.gphone} onChange={e => setK({ ...k, gphone: e.target.value.replace(/\D/g, '') })} />
      <label className="pay" style={{ marginTop: 12 }}><input type="checkbox" checked={k.ok} onChange={e => setK({ ...k, ok: e.target.checked })} style={{ width: 24, height: 24 }} /><div><small>I agree to NIN verification. A one-time fee of ₦300 will be deducted after my first delivery. I confirm my details are true.</small></div></label>
      <p className="err">{msg}</p><button className="btn" onClick={submit}>Submit for approval</button></>}
    <br /><Out /></div></>;
  const mine = os.filter(o => o.rider_id === me.id && o.status === 'picked'); const open = os.filter(o => o.status === 'ready' && !o.rider_id && (!me.city_id || o.vendors?.city_id === me.city_id));
  const owed = w ? w.owed : 0; const locked = w ? owed >= w.limit : false; const canPay = w ? owed - w.pending > 0 : false;
  const card = (o: any, act: string, label: string) => <div key={o.id}><div className="line"><div><b>{o.code}</b> · {o.vendors?.shop_name}<br /><small>{o.address} ({o.distance_km} km)<br />Collect {naira(o.food_total + o.delivery_fee)} · You keep {naira(o.delivery_fee - o.platform_fee)}</small></div>
    <div><a className="mini o" style={{ display: 'inline-block', lineHeight: '38px', textDecoration: 'none' }} href={`https://www.google.com/maps/dir/?api=1&destination=${act === 'picked' ? o.vendors?.lat + ',' + o.vendors?.lng : o.dest_lat + ',' + o.dest_lng}`} target="_blank">🧭</a><button className="mini" onClick={() => st(o.id, act)}>{label}</button></div></div>{act === 'delivered' && <ReportBox code={o.code} targets={[['customer', 'Customer'], ['vendor', 'Kitchen']]} />}</div>;
  return <><Top /><div className="wrap" style={{ paddingTop: 12 }}><LangBar /><h2>🏍️ {me.name}</h2>
    {locked && <p className="err"><b>🔒 You owe {naira(owed)}. New jobs are paused until you pay and admin confirms.</b></p>}
    <button className={'pay ' + (on ? 'on' : '')} onClick={() => setOn(!on)}><span>{on ? '🟢' : '⚪'}</span><div><b>{on ? 'Online — sharing location' : 'Offline'}</b><small>Tap to change</small></div></button>
    {!ringOn && <button className="btn alt" onClick={enable}>🔔 Turn on job sound</button>}<Link className="btn ghost" style={{ marginTop: 8 }} href="/activity">📊 Job history, earnings &amp; reports</Link>
    <h2>My delivery</h2>{mine.map(o => card(o, 'delivered', 'Delivered ✓'))}{!mine.length && <p className="note">None now.</p>}
    <h2>New jobs</h2>{!locked && open.map(o => card(o, 'picked', 'Pick up'))}{!open.length && !locked && <p className="note">No jobs yet. Stay online.</p>}
    {w && <><h2>💰 Wallet</h2><div className="sum"><p><span>Deliveries</span><span>{w.deliveries}</span></p><p><span>Delivery fees collected</span><span>{naira(w.fees)}</span></p><p><span>You keep (85%)</span><span>{naira(w.keep)}</span></p><p><span>Sent, waiting admin</span><span>{naira(w.pending)}</span></p><p className="t"><span>You owe NiajaChow</span><span>{naira(owed)}</span></p><p className="note">Owed = food money for vendors + our 15%. Limit {naira(w.limit)}.</p></div>
      <div className="code" style={{ fontSize: 15 }}>{acct.bank_name} · {acct.account_no}<br /><small>{acct.account_name}</small></div>
      {canPay && <button className="btn" onClick={paid}>I have paid</button>}</>}
    <p className="err">{msg}</p><Out /></div></>;
}
