'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/sb';
import { useMe, usePoll } from '@/lib/app';
export default function Bell() {
  const me = useMe(); const [open, setOpen] = useState(false); const [ns, setNs] = useState<any[]>([]); const [seen, setSeen] = useState(0);
  useEffect(() => { setSeen(Number(localStorage.getItem('nc_seen') || 0)); }, []);
  usePoll(async () => { if (!me) return; const { data } = await sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(20); setNs(data || []); }, 15000, [me?.id]);
  if (!me) return null;
  const unread = ns.filter(n => new Date(n.created_at).getTime() > seen).length;
  const toggle = () => { setOpen(!open); if (!open) { const t = Date.now(); localStorage.setItem('nc_seen', String(t)); setTimeout(() => setSeen(t), 2500); } };
  return <><button className="me" style={{ position: 'relative' }} onClick={toggle} aria-label="Notifications">🔔{unread > 0 && <b className="dot">{unread}</b>}</button>
    {open && <div className="sheet" onClick={() => setOpen(false)}><div className="pane" onClick={e => e.stopPropagation()}><div className="top"><h2>Notifications</h2><button className="x" onClick={() => setOpen(false)}>✕</button></div>
      {ns.map(n => <div className="line" key={n.id}><div><b>{n.title}</b><br /><small>{n.body}</small></div><small>{new Date(n.created_at).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}</small></div>)}
      {!ns.length && <p className="note">No notifications yet.</p>}</div></div>}</>;
}
