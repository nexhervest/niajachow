'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/sb';
export default function Ops() {
  const r = useRouter(); const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [step, setStep] = useState<'login' | 'enroll' | 'code'>('login');
  const [qr, setQr] = useState(''); const [secret, setSecret] = useState(''); const [fid, setFid] = useState(''); const [code, setCode] = useState(''); const [err, setErr] = useState('');
  const login = async () => {
    setErr(''); const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pw }); if (error) return setErr('Wrong email or password');
    const { data: l } = await sb.auth.mfa.listFactors();
    for (const x of l?.all || []) if (x.status === 'unverified') await sb.auth.mfa.unenroll({ factorId: x.id });
    const f = l?.totp?.[0];
    if (f) { setFid(f.id); setStep('code'); return; }
    const { data, error: e2 } = await sb.auth.mfa.enroll({ factorType: 'totp' }); if (e2) return setErr(e2.message);
    setFid(data.id); setQr(data.totp.qr_code); setSecret(data.totp.secret); setStep('enroll');
  };
  const verify = async () => {
    const ch = await sb.auth.mfa.challenge({ factorId: fid }); if (ch.error) return setErr(ch.error.message);
    const v = await sb.auth.mfa.verify({ factorId: fid, challengeId: ch.data.id, code: code.trim() }); if (v.error) return setErr('Wrong code'); r.replace('/admin');
  };
  return <div className="wrap" style={{ paddingTop: 40 }}><h2>🔐 Staff login</h2>
    {step === 'login' && <><label className="f">Email</label><input className="in" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} />
      <label className="f">Password</label><input className="in" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} /><p className="err">{err}</p><button className="btn" onClick={login}>Continue</button></>}
    {step === 'enroll' && <><p>First time: scan this with Google Authenticator or Microsoft Authenticator, then type the 6-digit code.</p><img src={qr} alt="QR" style={{ width: 200, display: 'block', margin: '0 auto' }} /><p className="note" style={{ wordBreak: 'break-all' }}>Or type this key: {secret}</p>
      <input className="in" inputMode="numeric" maxLength={6} placeholder="6-digit code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /><p className="err">{err}</p><button className="btn" onClick={verify}>Verify &amp; enter</button></>}
    {step === 'code' && <><p>Open your authenticator app and type the 6-digit code.</p><input className="in" inputMode="numeric" maxLength={6} placeholder="6-digit code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /><p className="err">{err}</p><button className="btn" onClick={verify}>Enter</button></>}
  </div>;
}
