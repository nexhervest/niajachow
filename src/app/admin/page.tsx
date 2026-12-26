'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { sb } from '@/lib/sb';
import { naira, useMe, usePoll } from '@/lib/app';
import { Out, Top } from '@/components/ui';
import CityAdmin from '@/components/CityAdmin';
const LiveMap = dynamic(() => import('@/components/LiveMap'), { ssr: false });
export default function Admin() {
  const me = useMe('admin'); const r = useRouter();
  const [rs, setRs] = useState<any[]>([]); const [vs, setVs] = useState<any[]>([]); const [os, setOs] = useState<any[]>([]); const [pend, setPend] = useState<any[]>([]); const [pays, setPays] = useState<any[]>([]); const [locs, setLocs] = useState<any[]>([]);
  const [st, setSt] = useState<any>(null); const [bc, setBc] = useState({ role: '', title: '', body: '' }); const [reps, setReps] = useState<any[]>([]); const [flags, setFlags] = useState<any[]>([]); const [susp, setSusp] = useState<any[]>([]); const [kycs, setKycs] = useState<any[]>([]); const [fb, setFb] = useState<any[]>([]); const [set, setSet] = useState<Record<string, string>>({}); const [msg, setMsg] = useState(''); const [show, setShow] = useState<string>('');
  const [rp, setRp] = useState(''); const [tmp, setTmp] = useState('');
  useEffect(() => { sb.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => { if (data && data.currentLevel !== 'aal2') r.replace('/ops'); }); }, [r]);
  const load = async () => {
    if (!me) return;
    setSt((await sb.rpc('admin_stats')).data); setRs((await sb.rpc('admin_riders')).data || []); setVs((await sb.rpc('admin_vendors')).data || []);
    setOs((await sb.from('orders').select('code,status,food_total,delivery_fee,cust_name,vendors(shop_name)').order('created_at', { ascending: false }).limit(40)).data || []);
    setPend(((await sb.from('profiles').select('*').eq('approved', false)).data || []).filter((p: any) => p.role !== 'rider' && p.role !== 'admin' && !p.suspended));
    setSusp((await sb.from('profiles').select('*').eq('suspended', true)).data || []);
    setReps((await sb.from('reports').select('*').eq('status', 'open').order('created_at', { ascending: false })).data || []); setFlags((await sb.from('customer_flags').select('*').eq('cod_blocked', true)).data || []);
    setPays((await sb.from('rider_payments').select('*, profiles(name,phone)').eq('status', 'pending')).data || []);
    setLocs((await sb.from('rider_locations').select('*, profiles(name)')).data || []);
    setFb((await sb.from('feedback').select('*').order('created_at', { ascending: false }).limit(20)).data || []);
    if (me.is_super) setKycs((await sb.from('rider_kyc').select('*, profiles(name,phone)').eq('status', 'submitted')).data || []);
    setSet(Object.fromEntries(((await sb.from('settings').select('*')).data || []).map((x: any) => [x.key, x.value])));
  };
  usePoll(load, 10000, [me?.id]);
  const call = async (fn: string, args: object) => { const { error } = await sb.rpc(fn, args); setMsg(error ? error.message : ''); load(); };
  const save = async () => { for (const k of ['bank_name', 'account_no', 'account_name', 'whatsapp', 'cash_limit', 'nin_fee', 'banner_title', 'banner_text']) { const { error } = await sb.from('settings').upsert({ key: k, value: set[k] || '' }); if (error) return setMsg(error.message); } setMsg('✅ Saved'); };
  const reset = async () => { const { data: { session } } = await sb.auth.getSession(); const res = await fetch('/api/admin/reset-pin', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session?.access_token }, body: JSON.stringify({ phone: rp }) }); const j = await res.json(); setTmp(res.ok ? `${j.name}: temporary PIN ${j.pin}` : j.error); };
  const remind = (x: any) => window.open(`https://wa.me/234${String(x.phone).replace(/^0/, '')}?text=${encodeURIComponent(`Hello ${x.name}, you owe NiajaChow ${naira(x.owed)} (food money + 15%). Please send to ${set.bank_name} ${set.account_no} (${set.account_name}) then tap "I have paid" in the app. Thank you!`)}`, '_blank');
  if (!me) return <><Top /><p className="empty">…</p></>;
  const fees = rs.reduce((s, x) => s + Number(x.fees), 0), com = rs.reduce((s, x) => s + Number(x.commission), 0), owed = rs.reduce((s, x) => s + Number(x.owed), 0), toPay = vs.reduce((s, x) => s + Number(x.earned) - Number(x.paid), 0);
  const mask = (n: string) => '•••••••' + n.slice(-4);
  return <><Top /><div className="wrap" style={{ paddingTop: 12 }}><h2>🛠️ {me.is_super ? 'Super admin' : 'Staff'}</h2>
    <div className="sum"><p><span>Deliveries done</span><span>{rs.reduce((s, x) => s + Number(x.deliveries), 0)}</span></p><p><span>Active orders</span><span>{os.filter(o => ['new', 'accepted', 'ready', 'picked'].includes(o.status)).length}</span></p><p><span>Delivery fees</span><span>{naira(fees)}</span></p><p className="t"><span>NiajaChow 15%</span><span>{naira(com)}</span></p><p><span>Riders hold (to collect)</span><span>{naira(owed)}</span></p><p><span>Vendors to pay</span><span>{naira(toPay)}</span></p></div>
    <p className="err">{msg}</p>
    {st && <><h2>📊 Last 14 days</h2><div className="bars">{st.days.map((d: any) => <div key={d.day}><i style={{ height: Math.max(2, d.orders / Math.max(1, ...st.days.map((x: any) => x.orders)) * 60) }} />{d.orders}<br />{String(d.day).slice(5)}</div>)}</div>
      <div className="sum"><p><span>Orders (14 days)</span><span>{st.days.reduce((s: number, d: any) => s + d.orders, 0)}</span></p><p><span>Delivery fees</span><span>{naira(st.days.reduce((s: number, d: any) => s + Number(d.fees), 0))}</span></p><p className="t"><span>NiajaChow 15%</span><span>{naira(st.days.reduce((s: number, d: any) => s + Number(d.commission), 0))}</span></p></div>
      <h2>Top kitchens</h2>{st.vendors.map((x: any) => <div className="line" key={x.shop_name}><b>{x.shop_name}</b><span>{x.orders} orders · {naira(x.sales)}</span></div>)}<h2>Top riders</h2>{st.riders.map((x: any) => <div className="line" key={x.name}><b>{x.name}</b><span>{x.jobs} deliveries</span></div>)}</>}
    <h2>📣 Send notification</h2><select className="in" value={bc.role} onChange={e => setBc({ ...bc, role: e.target.value })}><option value="">Everyone</option><option value="customer">Customers</option><option value="vendor">Vendors</option><option value="rider">Riders</option></select>
    <input className="in" style={{ marginTop: 8 }} placeholder="Title" value={bc.title} onChange={e => setBc({ ...bc, title: e.target.value })} /><textarea className="in" style={{ marginTop: 8 }} placeholder="Message" value={bc.body} onChange={e => setBc({ ...bc, body: e.target.value })} />
    <br /><br /><button className="btn" onClick={async () => { const { error } = await sb.rpc('broadcast', { p_role: bc.role, p_title: bc.title, p_body: bc.body }); setMsg(error ? error.message : '✅ Notification sent'); if (!error) setBc({ role: '', title: '', body: '' }); }}>Send</button>
    <LiveMap pts={locs.filter(l => l.lat).map(l => ({ lat: l.lat, lng: l.lng, e: '🏍️', l: l.profiles?.name }))} />
    {me.is_super && <><h2>🪪 Rider verification</h2>{kycs.map(k => <div className="sum" key={k.rider_id}><p><b>{k.legal_name}</b><span>{k.profiles?.phone}</span></p>
      <p><span>NIN</span><span>{show === k.rider_id ? k.nin : mask(k.nin)} <button className="mini o" onClick={() => setShow(show === k.rider_id ? '' : k.rider_id)}>{show === k.rider_id ? 'Hide' : 'Show'}</button> <button className="mini" onClick={() => navigator.clipboard.writeText(k.nin)}>Copy</button></span></p>
      <p><span>Bike reg.</span><span>{k.plate}</span></p><p><span>Guarantor</span><span>{k.guarantor_name} · {k.guarantor_phone}</span></p>
      <p className="note">1) Confirm NIN on Arewa Gate  2) Call the guarantor  3) Approve</p>
      <button className="mini" onClick={() => call('review_kyc', { p_id: k.rider_id, p_ok: true, p_note: null })}>Approve</button> <button className="mini o" onClick={() => { const n = prompt('Reason (the rider will see this):'); if (n) call('review_kyc', { p_id: k.rider_id, p_ok: false, p_note: n }); }}>Reject</button></div>)}{!kycs.length && <p className="note">None waiting.</p>}</>}
    <h2>Vendors &amp; customers to approve</h2>{pend.map(p => <div className="line" key={p.id}><div><b>{p.name}</b><br /><small>{p.role} · {p.phone} · {p.area}</small></div><button className="mini" onClick={() => call('approve_user', { p_id: p.id })}>Approve</button></div>)}{!pend.length && <p className="note">None waiting.</p>}
    <h2>Riders</h2>{rs.map(x => <div className="line" key={x.id}><div><b>{x.name}</b> {x.rating ? `⭐${x.rating}` : ''}<br /><small>{x.deliveries} deliveries · holds {naira(x.owed)}{x.pending > 0 ? ` · pending ${naira(x.pending)}` : ''}</small></div>{x.owed > 0 && <button className="mini o" onClick={() => remind(x)}>Remind</button>}</div>)}
    <h2>Payments to confirm</h2>{pays.map(p => <div className="line" key={p.id}><div><b>{p.profiles?.name}</b><br /><small>{naira(p.amount)}</small></div><button className="mini" onClick={() => call('confirm_payment', { p_id: p.id })}>Confirm received</button></div>)}{!pays.length && <p className="note">None waiting.</p>}
    <h2>Vendors to pay</h2>{vs.filter(v => v.earned > v.paid).map(v => { const due = v.earned - v.paid; return <div className="line" key={v.id}><div><b>{v.shop_name}</b><br /><small>{v.bank_name || 'No bank yet'} · {v.account_no} · {v.account_name}</small></div><div><b>{naira(due)}</b> <button className="mini" onClick={() => call('pay_vendor', { p_vendor: v.id, p_amount: due })}>Mark paid</button></div></div>; })}{!vs.some(v => v.earned > v.paid) && <p className="note">Nothing to pay.</p>}
    <h2>Reset a PIN (customer care)</h2><p className="note">First verify the person (NIN name, guarantor call, recent orders).</p><input className="in" placeholder="User phone number" inputMode="numeric" maxLength={11} value={rp} onChange={e => setRp(e.target.value.replace(/\D/g, ''))} /><br /><br /><button className="btn ghost" onClick={reset}>Give temporary PIN</button>{tmp && <div className="code" style={{ fontSize: 15 }}>{tmp}</div>}
    <h2>⚠️ Reports ({reps.length})</h2>{reps.map(x => <div className="sum" key={x.id}><p><b>{x.reporter_role} → {x.target_role}</b><span>{x.order_code}</span></p><p><span>{x.target_name} · {x.target_phone}</span><span>{x.reason}</span></p><p className="note">“{x.note}”</p>
      {x.target_role === 'customer' && x.target_phone && <button className="mini o" onClick={() => call('block_cod', { p_phone: x.target_phone, p_block: true, p_note: x.note })}>Turn off pay-on-delivery for this customer</button>}
      {x.target_id && <button className="mini o" onClick={() => { if (confirm('Suspend this ' + x.target_role + '?')) call('set_suspended', { p_id: x.target_id, p_susp: true }); }}>Suspend</button>}
      <button className="mini" onClick={() => { const n = prompt('Note about how you handled this:'); if (n !== null) call('resolve_report', { p_id: x.id, p_note: n }); }}>Resolve</button></div>)}{!reps.length && <p className="note">No open reports.</p>}
    {flags.length > 0 && <><h2>Pay-on-delivery turned off</h2>{flags.map(x => <div className="line" key={x.phone}><div><b>{x.phone}</b><br /><small>{x.note}</small></div><button className="mini" onClick={() => call('block_cod', { p_phone: x.phone, p_block: false, p_note: null })}>Turn on</button></div>)}</>}
    {susp.length > 0 && <><h2>Suspended</h2>{susp.map(x => <div className="line" key={x.id}><div><b>{x.name}</b><br /><small>{x.role} · {x.phone}</small></div><button className="mini" onClick={() => call('set_suspended', { p_id: x.id, p_susp: false })}>Reinstate</button></div>)}</>}
    <h2>Latest orders</h2>{os.map(o => <div className="line" key={o.code}><div><b>{o.code}</b> · {o.vendors?.shop_name}<br /><small>{o.cust_name} · {naira(o.food_total + o.delivery_fee)}</small></div><span className={'pill ' + (o.status === 'delivered' ? 'paid' : 'pending')}>{o.status}</span></div>)}
    <h2>Customer feedback</h2>{fb.map(f => <div className="line" key={f.id}><div><b>{f.name || 'Anonymous'}</b> {f.phone}<br /><small>{f.message}</small></div></div>)}{!fb.length && <p className="note">No feedback yet.</p>}
    {me.is_super && <CityAdmin />}
    {me.is_super && <><h2>Settings (super admin)</h2>{[['bank_name', 'Bank'], ['account_no', 'Account number'], ['account_name', 'Account name'], ['whatsapp', 'WhatsApp (2348012345678)'], ['cash_limit', 'Rider cash limit ₦'], ['nin_fee', 'Rider NIN fee ₦'], ['banner_title', 'Home banner title (empty = hidden)'], ['banner_text', 'Home banner text']].map(([k, n]) => <div key={k}><label className="f">{n}</label><input className="in" value={set[k] || ''} onChange={e => setSet({ ...set, [k]: e.target.value })} /></div>)}<br /><button className="btn" onClick={save}>Save</button></>}
    <br /><Out /></div></>;
}
