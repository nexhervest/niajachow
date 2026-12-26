'use client';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { sb } from '@/lib/sb';
import { naira, usePoll } from '@/lib/app';
import { useT } from '@/lib/i18n';
import { LangBar, Top } from '@/components/ui';
import ReportBox from '@/components/ReportBox';
const LiveMap = dynamic(() => import('@/components/LiveMap'), { ssr: false });
const ORDER = ['new', 'accepted', 'ready', 'picked', 'delivered'];
export default function Track() {
  const { code } = useParams<{ code: string }>(); const { t } = useT();
  const [o, setO] = useState<any>(undefined); const [rt, setRt] = useState({ v: 0, r: 0, c: '' }); const [rated, setRated] = useState(false);
  usePoll(async () => { const { data } = await sb.rpc('track_order', { p_code: code }); setO(data); }, 5000, [code]);
  if (o === undefined) return <><Top /><p className="empty">…</p></>;
  if (!o) return <><Top /><p className="empty">Order not found.</p><Link className="btn" href="/">←</Link></>;
  const i = ORDER.indexOf(o.status); const k = [0, 1, 2, 2, 3][Math.max(i, 0)];
  const pts = [{ lat: o.vlat, lng: o.vlng, e: '🍲', l: o.shop }, { lat: o.dlat, lng: o.dlng, e: '📍', l: 'You' }];
  if (o.rlat) pts.push({ lat: o.rlat, lng: o.rlng, e: '🏍️', l: o.rider });
  return <><Top /><div className="wrap" style={{ paddingTop: 16 }}><LangBar />
    <div className="ok"><div className="big">{o.status === 'cancelled' ? '❌' : k === 3 ? '🎉' : '🍛'}</div><p>{t('show')}</p><div className="code">{o.code}</div></div>
    {o.status === 'cancelled' ? <p className="err">Order cancelled by the shop. Please order again.</p> : <div className="tl">{(t('st') as string[]).map((x, j) => <div key={j} className={j <= k ? 'done' : ''}><i>{j <= k ? '✓' : ''}</i>{x}</div>)}</div>}
    {o.status === 'delivered' && (rated ? <p className="ok"><b>⭐ Thank you for rating!</b></p> : <div className="sum"><h2>Rate your order</h2>{([['v', 'Kitchen'], ['r', 'Rider']] as const).map(([k, n]) => <div key={k}><b>{n}</b><div>{[1, 2, 3, 4, 5].map(s => <button key={s} className="star" onClick={() => setRt({ ...rt, [k]: s })}>{s <= rt[k] ? '⭐' : '☆'}</button>)}</div></div>)}<input className="in" placeholder="Comment (optional)" maxLength={300} value={rt.c} onChange={e => setRt({ ...rt, c: e.target.value })} /><br /><br /><button className="btn" disabled={!rt.v || !rt.r} onClick={async () => { await sb.rpc('rate_order', { p_code: o.code, p_vs: rt.v, p_rs: rt.r, p_comment: rt.c }); setRated(true); }}>Send rating</button></div>)}
    <LiveMap pts={pts} />
    <div className="sum"><p><span>{t('food')}</span><span>{naira(o.food)}</span></p><p><span>{t('dl')}</span><span>{naira(o.fee)}</span></p><p className="t"><span>{t('tot')}</span><span>{naira(o.total)}</span></p></div>
    <p><b>{(t('pc') as string).replace('{x}', naira(o.total))}</b></p>
    {o.ravatar && <img src={o.ravatar} alt="" style={{ width: 64, height: 64, borderRadius: 16, objectFit: 'cover' }} />}
    {o.rphone && <a className="btn alt" href={`tel:${o.rphone}`}>{t('call')} · {o.rider}</a>}
    <ReportBox code={o.code} targets={o.rider ? [['rider', 'Rider'], ['vendor', 'Kitchen']] : [['vendor', 'Kitchen']]} />
    <Link className="btn ghost" style={{ marginTop: 10 }} href="/">{t('oth')}</Link>
  </div></>;
}
