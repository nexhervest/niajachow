'use client';
import { useState } from 'react';
import { sb } from '@/lib/sb';
import { SITE } from '@/lib/site';
import { Top } from '@/components/ui';
export default function Help() {
  const [f, setF] = useState({ name: '', phone: '', message: '' }); const [done, setDone] = useState(false); const [err, setErr] = useState('');
  const send = async () => {
    if (f.message.trim().length < 3) return setErr('Please type your message');
    const { error } = await sb.from('feedback').insert({ name: f.name.trim() || null, phone: f.phone || null, message: f.message.trim() });
    if (error) setErr(error.message); else setDone(true);
  };
  return <><Top /><div className="wrap" style={{ paddingTop: 16 }}><h1>Help &amp; feedback</h1><p>We are happy to help. Choose how to reach us:</p>
    <a className="btn" href={`tel:${SITE.phones[0]}`}>📞 Call {SITE.phones[0]}</a><a className="btn ghost" style={{ marginTop: 8 }} href={`tel:${SITE.phones[1]}`}>📞 Call {SITE.phones[1]}</a>
    <a className="btn wa" href={SITE.wa('Hello NiajaChow, I need help')} target="_blank" rel="noreferrer">💬 Chat on WhatsApp</a>
    <a className="btn ghost" style={{ marginTop: 8 }} href={`mailto:${SITE.email}`}>✉️ {SITE.email}</a>
    <a className="btn ghost" style={{ marginTop: 8 }} href={SITE.tiktok} target="_blank" rel="noreferrer">TikTok {SITE.tiktokName}</a><a className="btn ghost" style={{ marginTop: 8 }} href={SITE.facebook} target="_blank" rel="noreferrer">Facebook</a>
    <h2>Send us feedback</h2>{done ? <p className="ok"><b>✅ Thank you! We have received your message.</b></p> : <>
      <input className="in" placeholder="Your name (optional)" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
      <input className="in" style={{ marginTop: 8 }} placeholder="Phone (optional)" inputMode="numeric" maxLength={11} value={f.phone} onChange={e => setF({ ...f, phone: e.target.value.replace(/\D/g, '') })} />
      <textarea className="in" style={{ marginTop: 8, height: 120, padding: 12 }} placeholder="Tell us what went well or what we can fix" value={f.message} onChange={e => { setF({ ...f, message: e.target.value }); setErr(''); }} />
      <p className="err">{err}</p><button className="btn" onClick={send}>Send</button></>}
    <h2>FAQs</h2>{[['How do I pay?', 'Pay cash or transfer to the rider when your food arrives. Online payment is coming soon.'], ['How is delivery fee calculated?', 'By distance from the kitchen to you: ₦300 plus ₦150 per km, minimum ₦500. You see the fee before you order.'], ['My order is late. What do I do?', 'Open your order from the Orders tab to see the rider on the map and call them. Still stuck? Use “Report a problem” or call customer care.'], ['How do I become a rider or sell food?', 'Tap Profile, then Join, and choose “I deliver food” or “I sell food”. Admin approves you after checks.'], ['Forgot my PIN?', 'Use the reset page with your recovery code, or call customer care.']].map(([q, a]) => <details key={q} className="sum"><summary><b>{q}</b></summary><p>{a}</p></details>)}
    <h2>Forgot your PIN?</h2><p>Use the <a href="/reset"><b>reset page</b></a> with your recovery code. Lost it? Call customer care and we will verify you and give a temporary PIN.</p></div></>;
}
