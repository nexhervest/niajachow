import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/server';
export const dynamic = 'force-dynamic';
// Safe self-check: shows only yes/no answers and the names of missing database parts. Never shows keys.
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const env = { url: !!url && !url.includes('placeholder'), anon: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== 'placeholder', service: !!process.env.SUPABASE_SERVICE_ROLE_KEY };
  let db: any = null, auth = 'not checked', err = '';
  if (env.url && env.service) {
    try { const a = adminDb(); const r = await a.rpc('health_check'); if (r.error) err = r.error.message; else db = r.data;
      const u = await a.auth.admin.listUsers({ page: 1, perPage: 1 }); auth = u.error ? 'error: ' + u.error.message : 'ok'; } catch (e: any) { err = String(e?.message || e); }
  }
  return NextResponse.json({ env, db, auth, err });
}
