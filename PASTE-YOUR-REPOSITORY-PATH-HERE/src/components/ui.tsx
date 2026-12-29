'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LG, setLang, useT } from '@/lib/i18n';
import { sb } from '@/lib/sb';
import { home, useMe } from '@/lib/app';
import Bell from './Bell';
export const LangBar = () => { const { l } = useT(); return <div className="lang">{LG.map(([k, n]) => <button key={k} className={k === l ? 'on' : ''} onClick={() => setLang(k)}>{n}</button>)}</div>; };
export function Top() {
  const me = useMe();
  return <header><div className="wrap"><Link href="/" className="logo" aria-label="NiajaChow" /><div className="name">Niaja<b>Chow</b></div>
    <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}><Bell /><Link className="me" href={me ? home(me.role) : '/join'} aria-label="Account">👤</Link></div></div></header>;
}
export function Out() {
  const r = useRouter(); const { t } = useT();
  return <button className="btn ghost" onClick={async () => { await sb.auth.signOut(); r.push('/'); }}>{t('out')}</button>;
}
export function Splash() { return <div id="splash"><img src="/icon.svg" alt="" /><b>Niaja<i>Chow</i></b><span>Good food. Fast delivery.</span><div className="ld" /></div>; }
