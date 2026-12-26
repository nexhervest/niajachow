'use client';
import { useState } from 'react';
import { sb } from '@/lib/sb';
const REASONS = ['Did not pay / refused to pay', 'Fake order', 'Not at the address / not answering', 'Rude behaviour', 'Wrong or bad food', 'Late or never came', 'Other'];
export default function ReportBox({ code, targets }: { code: string; targets: [string, string][] }) {
  const [open, setOpen] = useState(false); const [tg, setTg] = useState(targets[0][0]); const [reason, setReason] = useState(REASONS[0]); const [note, setNote] = useState(''); const [msg, setMsg] = useState(''); const [done, setDone] = useState(false);
  const send = async () => { const { error } = await sb.rpc('report_issue', { p_code: code, p_target: tg, p_reason: reason, p_note: note }); if (error) setMsg(error.message); else { setDone(true); setMsg(''); } };
  if (done) return <p className="note"><b>✅ Report sent. Admin will look into it.</b></p>;
  if (!open) return <button className="lnk" style={{ margin: '6px 0' }} onClick={() => setOpen(true)}>⚠️ Report a problem</button>;
  return <div className="sum"><b>Report a problem ({code})</b>
    <label className="f">Who?</label><select className="in" value={tg} onChange={e => setTg(e.target.value)}>{targets.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
    <label className="f">What happened?</label><select className="in" value={reason} onChange={e => setReason(e.target.value)}>{REASONS.map(r => <option key={r}>{r}</option>)}</select>
    <label className="f">Tell us more (required)</label><textarea className="in" maxLength={1000} placeholder="Write what happened, in your own words…" value={note} onChange={e => { setNote(e.target.value); setMsg(''); }} />
    <p className="err">{msg}</p><button className="btn" onClick={send}>Send report</button><button className="lnk" onClick={() => setOpen(false)}>Cancel</button></div>;
}
