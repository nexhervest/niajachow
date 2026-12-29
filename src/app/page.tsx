'use client';
import { kindIcon } from '@/lib/app';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { sb } from '@/lib/sb';
import { fee, findArea, km, naira, phoneOk, useMe } from '@/lib/app';
import { useCity } from '@/lib/city';
import { useT } from '@/lib/i18n';
import AreaInput from '@/components/AreaInput';
import { LangBar, Out, Top } from '@/components/ui';
import { useFavs } from '@/lib/favs';
const LiveMap = dynamic(() => import('@/components/LiveMap'), { ssr: false });
type M = { id: string; name: string; category: string; price: number; emoji: string; image_url?: string | null; vendor_id: string; vendors: { shop_name: string; lat: number; lng: number; is_open: boolean } };
const CATS = ['All', 'Spooned', 'Swallow', 'Soup', 'Grills', 'Snacks', 'Drinks'];
const ago = (d: string) => { const m = Math.max(1, Math.round((Date.now() - new Date(d).getTime()) / 60000)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
export default function Home() {
  const { t } = useT(); const r = useRouter(); const me = useMe(); const { cities, city, areas, setCity } = useCity();
  const [ms, setMs] = useState<M[] | null>(null); const [cat, setCat] = useState('All'); const [q, setQ] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({}); const [open, setOpen] = useState(false);
  const [area, setArea] = useState(''); const [map, setMap] = useState(false); const [gps, setGps] = useState<[number, number] | null>(null);
  const [f, setF] = useState({ name: '', phone: '', addr: '' }); const [pay, setPay] = useState('cash');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [wa, setWa] = useState(''); const [shop, setShop] = useState('');
  const { favs, toggle: toggleFav } = useFavs(); const [banner, setBanner] = useState<{ t: string; b: string } | null>(null); const [act, setAct] = useState<any>(null); const [info, setInfo] = useState(''); const [addrs, setAddrs] = useState<any[]>([]); const [tr, setTr] = useState<any>(null); const [top, setTop] = useState<any[]>([]);
  useEffect(() => { setShop(new URLSearchParams(window.location.search).get('shop') || ''); sb.from('settings').select('*').then(({ data }) => { const s = Object.fromEntries((data || []).map((x: any) => [x.key, x.value])); setWa(s.whatsapp || ''); setBanner(s.banner_title ? { t: s.banner_title, b: s.banner_text } : null); });
    const c = localStorage.getItem('nc_last'); if (c) sb.rpc('track_order', { p_code: c }).then(({ data }) => { if (data && !['delivered', 'cancelled'].includes(data.status)) setAct(data); }); }, []);
  useEffect(() => { if (me) sb.from('addresses').select('*').eq('user_id', me.id).then(({ data }) => setAddrs(data || [])); }, [me?.id]); // eslint-disable-line
  useEffect(() => {
    if (!city) return; setMs(null);
    sb.from('menu_items').select('id,name,category,price,emoji,image_url,vendor_id,vendors!inner(shop_name,lat,lng,is_open,city_id)').eq('available', true).eq('vendors.city_id', city.id)
      .then(({ data }) => setMs(((data || []) as unknown as M[]).filter(m => m.vendors.is_open)));
    sb.rpc('trending', { p_city: city.id }).then(({ data }) => setTr(data));
    sb.rpc('kitchens').then(({ data }) => setTop(((data || []) as any[]).filter(k => k.city_id === city.id).sort((a, b) => Number(b.is_open) - Number(a.is_open) || (b.rating || 0) - (a.rating || 0)).slice(0, 8)));
  }, [city?.id]); // eslint-disable-line
  useEffect(() => { if (me) setF(x => ({ ...x, name: x.name || me.name, phone: x.phone || me.phone })); }, [me]);
  const list = (ms || []).filter(m => (!shop || m.vendor_id === shop) && (cat === 'All' || m.category === cat) && (m.name + m.vendors.shop_name).toLowerCase().includes(q.toLowerCase()));
  const lines = (ms || []).filter(m => cart[m.id]);
  const sub = lines.reduce((s, m) => s + m.price * cart[m.id], 0); const cnt = Object.values(cart).reduce((a, b) => a + b, 0);
  const v = lines[0]?.vendors; const dest = gps || findArea(areas, area);
  const d = v && dest ? km([v.lat, v.lng], dest) : 0; const fe = v && dest ? fee(d) : 0;
  const add = (m: M, n: number) => setCart(c => {
    const other = Object.keys(c).some(id => (ms || []).find(x => x.id === id)?.vendor_id !== m.vendor_id);
    const b = other ? {} : c; const q2 = (b[m.id] || 0) + n; const o = { ...b } as Record<string, number>;
    if (q2 > 0) o[m.id] = q2; else delete o[m.id]; return o;
  });
  const step = (m: M) => cart[m.id] ? <div className="step"><button className="minus" onClick={() => add(m, -1)}>−</button><b>{cart[m.id]}</b><button onClick={() => add(m, 1)}>+</button></div> : <button className="add" onClick={() => add(m, 1)}>{t('add')}</button>;
  const check = () => f.name.trim().length < 2 ? t('e1') : !phoneOk(f.phone) ? t('e2') : f.addr.trim().length < 6 ? t('e3') : !dest ? t('nh') : '';
  const place = async () => {
    const e = check(); if (e) return setErr(e);
    setBusy(true); setErr('');
    const { data, error } = await sb.rpc('place_order', { p_vendor: lines[0].vendor_id, p_items: lines.map(m => ({ id: m.id, qty: cart[m.id] })), p_name: f.name.trim(), p_phone: f.phone, p_address: f.addr.trim(), p_lat: dest![0], p_lng: dest![1], p_pay: pay });
    setBusy(false); if (error) return setErr(error.message); localStorage.setItem('nc_last', String(data)); r.push('/track/' + data);
  };
  const sendWa = () => {
    const m = `Hello NiajaChow, I want to order:\n${lines.map(x => `- ${cart[x.id]}x ${x.name} (${naira(x.price * cart[x.id])})`).join('\n')}\nShop: ${v?.shop_name}\nFood: ${naira(sub)}\nDelivery (${d.toFixed(1)} km, ${area || 'GPS pin'}, ${city?.name}): ${naira(fe)}\nTotal: ${naira(sub + fe)}\nName: ${f.name}\nPhone: ${f.phone}\nAddress: ${f.addr}\nMap: https://maps.google.com/?q=${dest?.[0]},${dest?.[1]}`;
    window.open(`https://wa.me/${wa}?text=${encodeURIComponent(m)}`, '_blank');
  };
  const geo = () => navigator.geolocation.getCurrentPosition(p => setGps([p.coords.latitude, p.coords.longitude]), () => setErr('Please allow location'));
  const home = !q && cat === 'All' && !shop;
  return <>
    <Top />
    <div className="wrap"><LangBar />
      {cities.length > 1 ? <select className="in" style={{ marginTop: 10 }} value={city?.id || ''} onChange={e => { setCity(e.target.value); setArea(''); setGps(null); setCart({}); }}>{cities.map(c => <option key={c.id} value={c.id}>📍 {c.name}, {c.state}</option>)}</select> : city && <p className="note">📍 {city.name}, {city.state}</p>}
      <section className="hero"><h1 dangerouslySetInnerHTML={{ __html: t('hh') }} /><p>{t('hp')}</p><div className="search">🔍<input value={q} onChange={e => setQ(e.target.value)} placeholder={t('sp')} /></div></section>
      <div className="steps"><div><span>👆</span><u>{t('s1')}</u></div><div><span>🛍️</span><u>{t('s2')}</u></div><div><span>🏍️</span><u>{t('s3')}</u></div></div>
      {act && <Link className="promo" href={`/track/${act.code}`}><b>🛵 Track your order {act.code}</b><p>{(t('st') as string[])[[0, 1, 2, 2][['new', 'accepted', 'ready', 'picked'].indexOf(act.status)]]}</p></Link>}
      {banner && <div className="promo"><b>{banner.t}</b><p>{banner.b}</p></div>}
      <div className="tiles">{([['🍲', 'Kitchens', '/kitchens'], ['🥖', 'Bakeries', '/kitchens?kind=bakery'], ['🔥', 'Street food & grills', '/kitchens?kind=grill'], ['🛒', 'Local markets', ''], ['🏪', 'Shops', ''], ['💊', 'Pharmacies', '']] as [string, string, string][]).map(([e, n, h]) => <button key={n} className={'tile' + (h ? '' : ' soon')} onClick={() => h ? r.push(h) : setInfo(n + ' are coming soon. Kitchens and bakeries are open now!')}>{e}<span>{n}</span>{!h && <i>Soon</i>}</button>)}</div>{info && <p className="note">{info}</p>}
      {home && <>
        {top.length > 0 && <><h2>⭐ Featured</h2><div className="hscroll">{top.map(k => <Link key={k.id} href={`/kitchen/${k.id}`} className="fcard"><div className="fimg">{k.logo_url ? <img src={k.logo_url} alt="" /> : <span>{kindIcon(k.kind)}</span>}</div>
          <div className="frow"><b>{k.shop_name}</b><button className="heart" aria-label="Favourite" onClick={e => { e.preventDefault(); toggleFav(k.id); }}>{favs.includes(k.id) ? '❤️' : '🤍'}</button></div>
          <div className="frow"><small>🛵 From ₦500 · <span className={k.is_open ? 'ok2' : 'bad2'}>{k.is_open ? 'Open' : 'Closed'}</span></small><small>{k.rating ? `⭐ ${k.rating} (${k.reviews})` : 'New'}</small></div></Link>)}</div></>}
        {tr?.foods?.length > 0 && <><h2>🔥 Trending this week</h2>{tr.foods.map((x: any, i: number) => <Link key={i} className="trow" href={`/kitchen/${x.vendor_id}`}><div><b>{x.name}</b><small>{x.shop_name}</small></div><span>🔥 {x.n}</span></Link>)}</>}
        {tr?.recent?.length > 0 && <><h2>🕒 Recent orders</h2>{tr.recent.map((x: any, i: number) => <p className="note" key={i}>{x.name} · {x.shop_name} · {ago(x.created_at)}</p>)}</>}</>}
      <div className="chips">{CATS.map(c => <button key={c} className={c === cat ? 'on' : ''} onClick={() => setCat(c)}>{t('ca')[c] ?? c}</button>)}</div>
      {shop && <p className="note">Showing one kitchen · <button className="lnk" onClick={() => { setShop(''); history.replaceState(null, '', '/'); }}>show all</button></p>}
      <h2>{t('near')}</h2>
      {ms === null ? <p className="empty">…</p> : list.length === 0 ? <p className="empty">{t('emp')}</p> : list.map(m => <div className="item" key={m.id}><div className="pic">{m.image_url ? <img src={m.image_url} alt="" /> : m.emoji}</div><div className="inf"><h3>{m.name}</h3><small><Link href={`/kitchen/${m.vendor_id}`}>{m.vendors.shop_name}</Link></small><div className="price">{naira(m.price)}</div></div>{step(m)}</div>)}
      {me ? <div style={{ margin: '12px 0' }}><p><b>👋 {me.name.split(' ')[0] || 'Hi'}</b> <small>({me.role})</small></p>{me.role !== 'customer' && <Link className="btn alt" style={{ marginBottom: 8 }} href={'/' + me.role}>My dashboard</Link>}<Link className="btn ghost" style={{ marginBottom: 8 }} href="/activity">📊 My activity &amp; reports</Link><Out /></div>
        : <div style={{ display: 'flex', gap: 8, margin: '12px 0' }}><button className="btn alt" onClick={() => r.push('/join')}>{t('jn')}</button><button className="btn ghost" onClick={() => r.push('/join?login=1')}>{t('lgin')}</button></div>}
    </div>
    {cnt > 0 && !open && <div className="bar"><button className="btn" onClick={() => setOpen(true)}><span>🛍️ {cnt} {cnt > 1 ? t('items') : t('item')}</span><span>{t('view')} · {naira(sub)}</span></button></div>}
    {open && <div className="sheet"><div className="pane">
      <div className="top"><h2>{t('bk')}</h2><button className="x" onClick={() => setOpen(false)}>✕</button></div>
      {lines.map(m => <div className="line" key={m.id}><div>{m.emoji} <b>{m.name}</b><br /><small>{naira(m.price * cart[m.id])}</small></div>{step(m)}</div>)}
      {cnt === 0 && <p className="empty">{t('emp')}</p>}
      {addrs.length > 0 && <div className="chips">{addrs.map(a => <button key={a.id} onClick={() => { setF({ ...f, addr: a.address }); if (a.lat) { setGps([a.lat, a.lng]); } }}>🏠 {a.label}</button>)}</div>}
      <label className="f">{t('ar')}</label>
      <AreaInput areas={areas} value={area} onChange={a => { setArea(a); setGps(null); }} placeholder={areas[0]?.name + '…'} />
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><button className="btn ghost" onClick={geo}>{gps ? '✅ ' : ''}{t('gps')}</button><button className="btn ghost" onClick={() => setMap(!map)}>{t('pm')}</button></div>
      {map && <LiveMap center={city ? [city.lat, city.lng] : undefined} pts={dest ? [{ lat: dest[0], lng: dest[1], e: '📍' }] : []} onPick={(a, b) => setGps([a, b])} noFit />}
      {!dest && <p className="note">{t('nh')}</p>}
      <div className="sum"><p><span>{t('food')}</span><span>{naira(sub)}</span></p><p><span>{t('dl')} · {d.toFixed(1)} {t('km')}</span><span>{dest ? naira(fe) : '—'}</span></p><p className="note">{t('rate')}</p><p className="t"><span>{t('tot')}</span><span>{naira(sub + fe)}</span></p></div>
      <label className="f">{t('nm')}</label><input className="in" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder={t('nmP')} autoComplete="name" />
      <label className="f">{t('ph')}</label><input className="in" value={f.phone} inputMode="numeric" maxLength={11} placeholder="08012345678" onChange={e => setF({ ...f, phone: e.target.value.replace(/\D/g, '') })} autoComplete="tel" />
      <label className="f">{t('ad')}</label><input className="in" value={f.addr} onChange={e => setF({ ...f, addr: e.target.value })} placeholder={t('adP')} />
      <label className="f">{t('pay')}</label>
      <button className={'pay ' + (pay === 'cash' ? 'on' : '')} onClick={() => setPay('cash')}><span>💵</span><div><b>{t('cash')}</b><small>{t('cashS')}</small></div></button>
      <button className={'pay ' + (pay === 'transfer' ? 'on' : '')} onClick={() => setPay('transfer')}><span>🏦</span><div><b>{t('tr')}</b><small>{t('trS')}</small></div></button>
      {me && f.addr.trim().length > 5 && dest && <button className="lnk" onClick={async () => { await sb.from('addresses').insert({ user_id: me.id, label: area || 'Saved', address: f.addr.trim(), lat: dest[0], lng: dest[1] }); setAddrs((await sb.from('addresses').select('*').eq('user_id', me.id)).data || []); }}>💾 Save this address</button>}
      <p className="err">{err}</p>
      <button className="btn" disabled={busy || cnt === 0} onClick={place}>{busy ? '…' : `${t('place')} · ${naira(sub + fe)}`}</button>
      {wa && <button className="btn wa" onClick={() => check() ? setErr(check()) : sendWa()}>{t('wa')}</button>}
      <p className="note">{t('waS')}</p>
    </div></div>}
  </>;
}
