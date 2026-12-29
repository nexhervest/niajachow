'use client';
import { kindIcon } from '@/lib/app';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { sb } from '@/lib/sb';
import { useCity } from '@/lib/city';
import { Top } from '@/components/ui';
type K = { id: string; shop_name: string; area: string; kind: string; is_open: boolean; rating: number | null; reviews: number; items: number; city_id: string; logo_url?: string | null };
export default function Kitchens() {
  const { city } = useCity(); const [ks, setKs] = useState<K[] | null>(null); const [q, setQ] = useState(''); const [f, setF] = useState('all'); const [dishes, setDishes] = useState<any[]>([]);
  useEffect(() => { const k = new URLSearchParams(window.location.search).get('kind'); if (k) setF(k); }, []);
  useEffect(() => { if (q.trim().length < 2) { setDishes([]); return; } const h = setTimeout(() => { sb.from('menu_items').select('id,name,price,emoji,image_url,vendor_id,vendors!inner(shop_name,city_id,is_open)').eq('available', true).ilike('name', `%${q.trim()}%`).limit(8).then(({ data }) => setDishes(((data || []) as any[]).filter(d => !city || d.vendors.city_id === city.id))); }, 300); return () => clearTimeout(h); }, [q, city?.id]); // eslint-disable-line
  useEffect(() => { sb.rpc('kitchens').then(({ data }) => setKs((data || []) as K[])); }, []);
  const list = (ks || []).filter(k => (!city || k.city_id === city.id) && (k.shop_name + ' ' + (k.area || '')).toLowerCase().includes(q.toLowerCase()) && (f === 'all' || (f === 'open' ? k.is_open : f === 'top' ? !!k.rating : k.kind === f)))
    .sort((a, b) => f === 'top' ? (b.rating || 0) - (a.rating || 0) : Number(b.is_open) - Number(a.is_open) || (b.rating || 0) - (a.rating || 0));
  return <><Top /><div className="wrap" style={{ paddingTop: 16 }}><h1>Kitchens &amp; bakeries{city ? ` · ${city.name}` : ''}</h1>
    <div className="search">🔍<input value={q} onChange={e => setQ(e.target.value)} placeholder="Search kitchen, bakery or area…" /></div>
    <div className="chips">{[['all', 'All'], ['open', 'Open now'], ['top', '⭐ Top rated'], ['kitchen', '🍲 Kitchens'], ['bakery', '🥖 Bakeries'], ['grill', '🔥 Street Food & Grills']].map(([k, n]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{n}</button>)}</div>
    {dishes.length > 0 && <><h2>Dishes</h2>{dishes.map(d => <Link key={d.id} className="trow" href={`/kitchen/${d.vendor_id}`}><div><b>{d.emoji} {d.name}</b><small>{d.vendors.shop_name}</small></div><b>₦{d.price.toLocaleString('en-NG')}</b></Link>)}<h2>Kitchens</h2></>}
    {ks === null ? <p className="empty">…</p> : !list.length ? <p className="empty">No kitchen found.</p> : list.map(k => <Link key={k.id} href={`/kitchen/${k.id}`} className="item" style={{ textDecoration: 'none', color: 'inherit' }}><div className="pic">{k.logo_url ? <img src={k.logo_url} alt="" /> : kindIcon(k.kind)}</div>
      <div className="inf"><h3>{k.shop_name}</h3><small>{k.area || ''} · {k.items} items</small><div className="price">{k.rating ? `⭐ ${k.rating} (${k.reviews})` : 'New'}</div><span className={'pill ' + (k.is_open ? 'paid' : 'unpaid')}>{k.is_open ? 'Open' : 'Closed'}</span></div><span className="add" style={{ display: 'grid', placeItems: 'center' }}>View</span></Link>)}</div></>;
}
