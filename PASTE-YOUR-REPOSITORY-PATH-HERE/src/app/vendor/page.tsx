'use client';
import { kindIcon } from '@/lib/app';
import { useState } from 'react';
import { sb } from '@/lib/sb';
import { naira, useMe, usePoll } from '@/lib/app';
import { LangBar, Out, Top } from '@/components/ui';
import ReportBox from '@/components/ReportBox';
import PhotoPick from '@/components/PhotoPick';
import { useRing } from '@/lib/ring';
import Link from 'next/link';
export default function Vendor() {
  const me = useMe('vendor');
  const [v, setV] = useState<any>(null); const [os, setOs] = useState<any[]>([]); const [menu, setMenu] = useState<any[]>([]); const [w, setW] = useState<any>(null); const [bank, setBank] = useState({ bank_name: '', account_no: '', account_name: '' });
  const [nf, setNf] = useState({ name: '', price: '', category: 'Spooned', emoji: '🍛' }); const [msg, setMsg] = useState('');
  const load = async () => {
    if (!me) return;
    const { data: vv } = await sb.from('vendors').select('id,owner,shop_name,area,lat,lng,is_open,approved,kind,logo_url,cover_url,front_url').eq('owner', me.id).maybeSingle(); setV(vv); if (!vv) return;
    const [a, b, c] = await Promise.all([sb.from('orders').select('*').eq('vendor_id', vv.id).order('created_at', { ascending: false }).limit(30), sb.from('menu_items').select('*').eq('vendor_id', vv.id).order('created_at'), sb.rpc('vendor_wallet')]);
    setOs(a.data || []); setMenu(b.data || []); setW(c.data);
    setBank(x => x.account_no || !c.data ? x : { bank_name: c.data.bank_name || '', account_no: c.data.account_no || '', account_name: c.data.account_name || '' });
  };
  usePoll(load, 8000, [me?.id]);
  const { on: soundOn, enable } = useRing(os.some(o => o.status === 'new'));
  const savePhoto = async (col: string, u: string) => { await sb.from('vendors').update({ [col]: u }).eq('id', v.id); load(); };
  const st = async (id: string, s: string) => { const { error } = await sb.rpc('set_status', { p_order: id, p_status: s }); if (error) setMsg(error.message); load(); };
  const addItem = async () => {
    const price = parseInt(nf.price, 10); if (nf.name.trim().length < 2 || !(price > 0)) return setMsg('Type food name and price');
    const { error } = await sb.from('menu_items').insert({ vendor_id: v.id, name: nf.name.trim(), price, category: nf.category, emoji: nf.emoji }); setMsg(error ? error.message : ''); setNf({ ...nf, name: '', price: '' }); load();
  };
  const saveBank = async () => { if (!/^\d{10}$/.test(bank.account_no) || bank.bank_name.trim().length < 3 || bank.account_name.trim().length < 3) return setMsg('Bank name, 10-digit account number and account name please'); const { error } = await sb.from('vendors').update(bank).eq('id', v.id); setMsg(error ? error.message : '✅ Bank details saved'); };
  const pin = () => navigator.geolocation.getCurrentPosition(async p => { await sb.from('vendors').update({ lat: p.coords.latitude, lng: p.coords.longitude }).eq('id', v.id); setMsg('📍 Shop location saved'); }, () => setMsg('Please allow location'));
  if (!me || !v) return <><Top /><p className="empty">…</p></>;
  return <><Top /><div className="wrap" style={{ paddingTop: 12 }}><LangBar /><h2>{kindIcon(v.kind)} {v.shop_name}</h2>
    {!v.approved && <p className="note"><b>⏳ Waiting for admin approval. You can add your menu after approval.</b></p>}
    {v.approved && <>
      <Link className="btn ghost" href="/activity">📊 History, analytics &amp; reports</Link>
      <h2>📷 Shop photos</h2><PhotoPick uid={me.id} kind="logo" label="Profile picture" url={v.logo_url} onDone={u => savePhoto('logo_url', u)} /><PhotoPick uid={me.id} kind="cover" label="Cover picture" url={v.cover_url} onDone={u => savePhoto('cover_url', u)} /><PhotoPick uid={me.id} kind="front" label="Shop front" url={v.front_url} onDone={u => savePhoto('front_url', u)} />
      <button className={'pay ' + (v.is_open ? 'on' : '')} onClick={async () => { await sb.from('vendors').update({ is_open: !v.is_open }).eq('id', v.id); load(); }}><span>{v.is_open ? '🟢' : '⚪'}</span><div><b>{v.is_open ? 'Shop is OPEN' : 'Shop is CLOSED'}</b><small>Tap to change</small></div></button>
      <button className="btn ghost" onClick={pin}>📍 Save my shop location here</button>
      <h2>Orders</h2>{!soundOn && <button className="btn alt" onClick={enable}>🔔 Turn on order sound</button>}{os.some(o => o.status === 'new') && <p className="err"><b>🔔 New order waiting!</b></p>}
      {os.filter(o => ['new', 'accepted', 'ready'].includes(o.status)).map(o => <div key={o.id}><div className="line"><div><b>{o.code}</b> · {o.cust_name}<br /><small>{(o.items || []).map((x: any) => `${x.qty}x ${x.name}`).join(', ')}<br />{naira(o.food_total)} · {o.status}</small></div>
        {o.status === 'new' && <div><button className="mini o" onClick={() => st(o.id, 'cancelled')}>No</button><button className="mini" onClick={() => st(o.id, 'accepted')}>Accept</button></div>}
        {o.status === 'accepted' && <button className="mini" onClick={() => st(o.id, 'ready')}>Food ready</button>}{o.status === 'ready' && <small>⏳ Rider coming</small>}</div><ReportBox code={o.code} targets={[['customer', 'Customer'], ['rider', 'Rider']]} /></div>)}
      {!os.some(o => ['new', 'accepted', 'ready'].includes(o.status)) && <p className="note">No new orders.</p>}
      <h2>💰 My money</h2>{w && <div className="sum"><p><span>Earned (delivered orders)</span><span>{naira(w.earned)}</span></p><p><span>Paid to you</span><span>{naira(w.paid)}</span></p><p className="t"><span>We will pay you</span><span>{naira(w.earned - w.paid)}</span></p><p className="note">NiajaChow takes ₦0 from your food sales. We pay by bank transfer, normally the next business day.</p></div>}
      <label className="f">Your bank for payouts</label><input className="in" placeholder="Bank name (e.g. GTBank)" value={bank.bank_name} onChange={e => setBank({ ...bank, bank_name: e.target.value })} />
      <input className="in" style={{ marginTop: 8 }} placeholder="10-digit account number" inputMode="numeric" maxLength={10} value={bank.account_no} onChange={e => setBank({ ...bank, account_no: e.target.value.replace(/\D/g, '') })} />
      <input className="in" style={{ marginTop: 8 }} placeholder="Account name" value={bank.account_name} onChange={e => setBank({ ...bank, account_name: e.target.value })} /><br /><br /><button className="btn ghost" onClick={saveBank}>Save bank details</button>
      <h2>My menu</h2>
      {menu.map(m => <div className="line" key={m.id}><div>{m.image_url ? <img src={m.image_url} alt="" style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover', verticalAlign: 'middle', marginRight: 6 }} /> : m.emoji} <b>{m.name}</b><br /><small>{naira(m.price)} · {m.category}</small></div><div>
        <PhotoPick compact uid={me.id} kind="food" label="📷" onDone={async u => { await sb.from('menu_items').update({ image_url: u }).eq('id', m.id); load(); }} />
        <button className="mini o"  onClick={async () => { await sb.from('menu_items').update({ available: !m.available }).eq('id', m.id); load(); }}>{m.available ? 'Hide' : 'Show'}</button>
        <button className="mini" onClick={async () => { await sb.from('menu_items').delete().eq('id', m.id); load(); }}>🗑</button></div></div>)}
      <label className="f">Add food</label><input className="in" placeholder="Food name" value={nf.name} onChange={e => setNf({ ...nf, name: e.target.value })} />
      <input className="in" style={{ marginTop: 8 }} placeholder="Price (₦)" inputMode="numeric" value={nf.price} onChange={e => setNf({ ...nf, price: e.target.value.replace(/\D/g, '') })} />
      <select className="in" style={{ marginTop: 8 }} value={nf.category} onChange={e => setNf({ ...nf, category: e.target.value })}>{['Spooned', 'Swallow', 'Soup', 'Grills', 'Snacks', 'Drinks'].map(c => <option key={c}>{c}</option>)}</select>
      <input className="in" style={{ marginTop: 8 }} placeholder="Emoji 🍛" value={nf.emoji} onChange={e => setNf({ ...nf, emoji: e.target.value })} />
      <br /><br /><button className="btn" onClick={addItem}>+ Add to menu</button></>}
    <p className="err">{msg}</p><Out /></div></>;
}
