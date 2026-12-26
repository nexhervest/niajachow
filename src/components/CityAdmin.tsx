'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/sb';
export default function CityAdmin() {
  const [cs, setCs] = useState<any[]>([]); const [sel, setSel] = useState(''); const [as, setAs] = useState<any[]>([]); const [msg, setMsg] = useState('');
  const [nc, setNc] = useState({ name: '', state: '', lat: '', lng: '' }); const [na, setNa] = useState({ name: '', lat: '', lng: '' });
  const load = async () => { const c = (await sb.from('cities').select('*').order('name')).data || []; setCs(c); const id = sel || c[0]?.id; if (id) { setSel(id); setAs((await sb.from('areas').select('*').eq('city_id', id).order('name')).data || []); } };
  useEffect(() => { load(); }, [sel]); // eslint-disable-line
  const gps = (f: (la: string, lo: string) => void) => navigator.geolocation.getCurrentPosition(p => f(p.coords.latitude.toFixed(5), p.coords.longitude.toFixed(5)), () => setMsg('Please allow location'));
  const addCity = async () => { const { error } = await sb.from('cities').insert({ name: nc.name.trim(), state: nc.state.trim(), lat: +nc.lat, lng: +nc.lng }); setMsg(error ? error.message : '✅ City added (hidden from customers until you tap Show)'); setNc({ name: '', state: '', lat: '', lng: '' }); load(); };
  const addArea = async () => { const { error } = await sb.from('areas').insert({ city_id: sel, name: na.name.trim(), lat: +na.lat, lng: +na.lng }); setMsg(error ? error.message : '✅ Area added'); setNa({ name: '', lat: '', lng: '' }); load(); };
  return <><h2>🌍 Cities &amp; areas (super admin)</h2>
    {cs.map(c => <div className="line" key={c.id}><div><b>{c.name}</b>, {c.state}<br /><small>{c.active ? 'Visible to customers' : 'Hidden'}</small></div><div><button className="mini o" onClick={() => setSel(c.id)}>Areas</button><button className="mini" onClick={async () => { await sb.from('cities').update({ active: !c.active }).eq('id', c.id); load(); }}>{c.active ? 'Hide' : 'Show'}</button></div></div>)}
    <label className="f">Add a city</label><input className="in" placeholder="City (e.g. Osogbo)" value={nc.name} onChange={e => setNc({ ...nc, name: e.target.value })} />
    <input className="in" style={{ marginTop: 8 }} placeholder="State (e.g. Osun)" value={nc.state} onChange={e => setNc({ ...nc, state: e.target.value })} />
    <button className="btn ghost" style={{ marginTop: 8 }} onClick={() => gps((a, b) => setNc({ ...nc, lat: a, lng: b }))}>{nc.lat ? '✅ ' : ''}📍 Use my location as the city centre</button>
    <input className="in" style={{ marginTop: 8 }} placeholder="Latitude" value={nc.lat} onChange={e => setNc({ ...nc, lat: e.target.value })} /><input className="in" style={{ marginTop: 8 }} placeholder="Longitude" value={nc.lng} onChange={e => setNc({ ...nc, lng: e.target.value })} />
    <br /><br /><button className="btn" onClick={addCity}>Add city</button>
    {sel && <><label className="f">Areas in {cs.find(c => c.id === sel)?.name}</label>{as.map(a => <div className="line" key={a.id}><small>{a.name}</small><button className="mini o" onClick={async () => { await sb.from('areas').delete().eq('id', a.id); load(); }}>🗑</button></div>)}
      <input className="in" placeholder="Area name (e.g. Oke-Fia)" value={na.name} onChange={e => setNa({ ...na, name: e.target.value })} />
      <button className="btn ghost" style={{ marginTop: 8 }} onClick={() => gps((a, b) => setNa({ ...na, lat: a, lng: b }))}>{na.lat ? '✅ ' : ''}📍 I am in this area now</button>
      <input className="in" style={{ marginTop: 8 }} placeholder="Latitude" value={na.lat} onChange={e => setNa({ ...na, lat: e.target.value })} /><input className="in" style={{ marginTop: 8 }} placeholder="Longitude" value={na.lng} onChange={e => setNa({ ...na, lng: e.target.value })} />
      <br /><br /><button className="btn" onClick={addArea}>Add area</button></>}
    <p className="err">{msg}</p></>;
}
