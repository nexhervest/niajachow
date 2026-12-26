'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/sb';
import { naira, useMe, usePoll } from '@/lib/app';
import { Top } from '@/components/ui';
import ReportBox from '@/components/ReportBox';
const dayLabel = (d: Date) => d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
export default function Activity() {
  const me = useMe(); const r = useRouter(); const [os, setOs] = useState<any[]>([]); const [n, setN] = useState(15); const [kp, setKp] = useState<any>(null); const [ready, setReady] = useState(false);
  useEffect(() => { if (me === null) r.replace('/join?login=1'); else if (me?.role === 'admin') r.replace('/admin'); }, [me, r]);
  usePoll(async () => {
    if (!me || me.role === 'admin') return;
    let q = sb.from('orders').select('*, vendors(shop_name)').order('created_at', { ascending: false }).limit(300);
    if (me.role === 'customer') q = q.eq('customer_id', me.id); if (me.role === 'rider') q = q.eq('rider_id', me.id);
    setOs((await q).data || []); setReady(true);
    if (me.role === 'vendor' && !kp) { const { data: v } = await sb.from('vendors').select('id').eq('owner', me.id).maybeSingle(); if (v) setKp((await sb.rpc('kitchen_profile', { p_id: v.id })).data); }
  }, 20000, [me?.id]);
  if (!me || me.role === 'admin') return <><Top /><p className="empty">…</p></>;
  const ok = os.filter(o => o.status === 'delivered'); const tot = (o: any) => o.food_total + o.delivery_fee; const sum = (a: any[], f: (o: any) => number) => a.reduce((s, o) => s + f(o), 0);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return d; });
  const bars = days.map(d => ({ l: dayLabel(d), c: os.filter(o => new Date(o.created_at).toDateString() === d.toDateString()).length })); const mx = Math.max(1, ...bars.map(b => b.c));
  const weekAgo = Date.now() - 7 * 864e5; const wk = ok.filter(o => new Date(o.created_at).getTime() > weekAgo);
  const foods: Record<string, number> = {}; ok.forEach(o => (o.items || []).forEach((x: any) => { foods[x.name] = (foods[x.name] || 0) + x.qty; }));
  const topFoods = Object.entries(foods).sort((a, b) => b[1] - a[1]).slice(0, 3); const today = os.filter(o => new Date(o.created_at).toDateString() === new Date().toDateString());
  const targets = (o: any): [string, string][] => me.role === 'customer' ? [...(o.rider_id ? [['rider', 'Rider'] as [string, string]] : []), ['vendor', 'Kitchen']] : me.role === 'vendor' ? [['customer', 'Customer'], ...(o.rider_id ? [['rider', 'Rider'] as [string, string]] : [])] : [['customer', 'Customer'], ['vendor', 'Kitchen']];
  return <><Top /><div className="wrap" style={{ paddingTop: 16 }}><h1>📊 My activity</h1>
    <div className="sum">
      {me.role === 'customer' && <><p><span>Orders</span><span>{os.length}</span></p><p className="t"><span>Total spent (delivered)</span><span>{naira(sum(ok, tot))}</span></p></>}
      {me.role === 'vendor' && <><p><span>Orders today</span><span>{today.length}</span></p><p><span>Sales today (delivered)</span><span>{naira(sum(today.filter(o => o.status === 'delivered'), o => o.food_total))}</span></p><p><span>Sales this week</span><span>{naira(sum(wk, o => o.food_total))}</span></p><p className="t"><span>All-time sales</span><span>{naira(sum(ok, o => o.food_total))}</span></p>{kp && <p><span>Rating</span><span>{kp.rating ? `⭐ ${kp.rating} (${kp.reviews})` : 'No ratings yet'}</span></p>}</>}
      {me.role === 'rider' && <><p><span>Deliveries</span><span>{ok.length}</span></p><p><span>Earned this week (your 85%)</span><span>{naira(sum(wk, o => o.delivery_fee - o.platform_fee))}</span></p><p className="t"><span>Earned all time</span><span>{naira(sum(ok, o => o.delivery_fee - o.platform_fee))}</span></p></>}
    </div>
    <h2>Last 7 days (orders)</h2><div className="bars">{bars.map((b, i) => <div key={i}><i style={{ height: Math.max(2, b.c / mx * 60) }} />{b.c}<br />{b.l}</div>)}</div>
    {me.role === 'vendor' && topFoods.length > 0 && <><h2>Best sellers</h2>{topFoods.map(([a, c]) => <div className="line" key={a}><b>{a}</b><span>{c} sold</span></div>)}</>}
    <h2>History</h2>{!ready ? <p className="empty">…</p> : !os.length ? <p className="note">Nothing yet.</p> : os.slice(0, n).map(o => <div key={o.id}><div className="line"><div><b>{o.code}</b> · {me.role === 'vendor' ? o.cust_name : o.vendors?.shop_name}<br /><small>{dayLabel(new Date(o.created_at))} · {(o.items || []).map((x: any) => `${x.qty}x ${x.name}`).join(', ')}<br />{naira(tot(o))}</small></div>
      <div><span className={'pill ' + (o.status === 'delivered' ? 'paid' : o.status === 'cancelled' ? 'unpaid' : 'pending')}>{o.status}</span>{me.role === 'customer' && <Link className="mini o" style={{ display: 'inline-block', lineHeight: '38px', textDecoration: 'none' }} href={`/track/${o.code}`}>Open</Link>}</div></div>
      <ReportBox code={o.code} targets={targets(o)} /></div>)}
    {os.length > n && <button className="btn ghost" onClick={() => setN(n + 15)}>Show more</button>}
    <br /><Link className="btn ghost" href={me.role === 'customer' ? '/' : '/' + me.role}>← Back</Link></div></>;
}
