'use client';
import { kindIcon } from '@/lib/app';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { sb } from '@/lib/sb';
import { naira } from '@/lib/app';
import { Top } from '@/components/ui';
const LiveMap = dynamic(() => import('@/components/LiveMap'), { ssr: false });
export default function Kitchen() {
  const { id } = useParams<{ id: string }>(); const [k, setK] = useState<any>(undefined);
  useEffect(() => { sb.rpc('kitchen_profile', { p_id: id }).then(({ data }) => setK(data)); }, [id]);
  if (k === undefined) return <><Top /><p className="empty">…</p></>;
  if (!k) return <><Top /><p className="empty">Kitchen not found.</p></>;
  const groups: Record<string, any[]> = {}; (k.menu || []).forEach((m: any) => { (groups[m.category] ||= []).push(m); });
  return <><Top /><div className="wrap" style={{ paddingTop: 16 }}>
    {k.cover_url && <img className="cover" src={k.cover_url} alt="" />}
    <div className="ok">{k.logo_url ? <img src={k.logo_url} alt="" style={{ width: 80, height: 80, borderRadius: 20, objectFit: 'cover' }} /> : <div className="big">{kindIcon(k.kind)}</div>}<h1>{k.shop_name}</h1>
      <p>{k.area ? k.area + ', ' : ''}{k.city} · <span className={'pill ' + (k.is_open ? 'paid' : 'unpaid')}>{k.is_open ? 'Open now' : 'Closed'}</span></p>
      <p><b>{k.rating ? `⭐ ${k.rating}` : 'New'}</b> {k.reviews > 0 && `(${k.reviews} ratings)`} · {k.orders} orders delivered</p></div>
    {k.is_open ? <Link className="btn" href={`/?shop=${k.id}`}>Order from this kitchen</Link> : <p className="note"><b>This kitchen is closed right now. Please check again later.</b></p>}
    <h2>Menu</h2>{Object.keys(groups).map(c => <div key={c}><b>{c}</b>{groups[c].map((m: any) => <div className="line" key={m.id}><div>{m.image_url ? <img src={m.image_url} alt="" style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover', verticalAlign: 'middle', marginRight: 8 }} /> : m.emoji + ' '}{m.name}</div><b>{naira(m.price)}</b></div>)}</div>)}{!k.menu?.length && <p className="note">No food listed yet.</p>}
    {k.front_url && <><h2>Shop front</h2><img className="cover" src={k.front_url} alt="" /></>}<h2>Location</h2><LiveMap pts={[{ lat: k.lat, lng: k.lng, e: '🍲', l: k.shop_name }]} />
    {k.comments?.length > 0 && <><h2>What customers say</h2>{k.comments.map((c: any, i: number) => <p className="note" key={i}>{'⭐'.repeat(c.stars)} “{c.comment}”</p>)}</>}
    <p className="note">Had a problem with an order? Open your order page and use “Report a problem”.</p></div></>;
}
