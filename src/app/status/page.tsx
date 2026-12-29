'use client';
import { useEffect, useState } from 'react';
import { Top } from '@/components/ui';
const V: Record<string, string> = { rider_kyc: 'v2', vendor_payouts: 'v2', audit_log: 'v2', recovery: 'v2', ratings: 'v2', feedback: 'v2', is_super: 'v2', submit_kyc: 'v2', review_kyc: 'v2', rider_owed: 'v2', admin_vendors: 'v2', pay_vendor: 'v2', vendor_wallet: 'v2', rate_order: 'v2', kitchens: 'v2', cities: 'v3', areas: 'v3', reports: 'v3', customer_flags: 'v3', kitchen_profile: 'v3', trending: 'v3', report_issue: 'v3', resolve_report: 'v3', block_cod: 'v3', set_suspended: 'v3', notifications: 'v4', broadcast: 'v4', admin_stats: 'v4', addresses: 'v5' };
export default function Status() {
  const [d, setD] = useState<any>(null); const [e, setE] = useState('');
  useEffect(() => { fetch('/api/health').then(r => r.json()).then(setD).catch(() => setE('Could not load /api/health. The server may be down.')); }, []);
  const row = (ok: boolean, label: string, fix?: string) => <div className="line"><div>{ok ? '✅' : '❌'} <b>{label}</b>{!ok && fix && <><br /><small>{fix}</small></>}</div></div>;
  const miss: string[] = d?.db ? [...d.db.missing_tables, ...d.db.missing_functions] : []; const need = Array.from(new Set(miss.map(m => V[m]).filter(Boolean))).sort();
  return <><Top /><div className="wrap" style={{ paddingTop: 16 }}><h1>🩺 System check</h1><p className="note">This page shows only yes/no answers, never your keys.</p>
    {e && <p className="err">{e}</p>}{!d && !e && <p className="empty">…</p>}
    {d && <>{row(d.env.url, 'Supabase address (NEXT_PUBLIC_SUPABASE_URL)', 'Missing. Add it in your host settings (Netlify/Vercel) or .env.local, then rebuild.')}
      {row(d.env.anon, 'Supabase public key (NEXT_PUBLIC_SUPABASE_ANON_KEY)', 'Missing. Add the anon/publishable key, then rebuild.')}
      {row(d.env.service, 'Secret server key (SUPABASE_SERVICE_ROLE_KEY)', 'Missing. Recovery codes and PIN reset cannot work without it.')}
      {row(d.auth === 'ok', 'Server can talk to Supabase login', d.auth)}
      {d.err && <p className="err">Database check failed: {d.err}. {/health_check/.test(d.err) ? 'Run upgrade_v6.sql in the Supabase SQL Editor.' : ''}</p>}
      {d.db && <>{row(d.db.signup_trigger, 'Sign-up creates a profile (database trigger)', 'Missing: registration will fail. Run schema.sql / upgrade files.')}
        {row(d.db.orders_trigger, 'Order notifications', 'Run upgrade_v4.sql')}{row(d.db.photos_bucket, 'Photo storage', 'Run upgrade_v4.sql')}
        {row(d.db.cities > 0, `Cities (${d.db.cities}) and areas (${d.db.areas})`, 'Run upgrade_v3.sql')}
        {row(/grill/.test(d.db.vendor_kinds || ''), 'Street food & grills vendor type', 'Run upgrade_v6.sql')}
        {row(!miss.length, 'All tables and functions present', 'Missing: ' + miss.join(', '))}
        {need.length > 0 && <p className="err"><b>Fix: run in Supabase SQL Editor, each once: {need.map(n => `upgrade_${n}.sql`).join(', ')}</b></p>}</>}</>}
  </div></>;
}
