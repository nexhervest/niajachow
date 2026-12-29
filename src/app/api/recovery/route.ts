import { NextResponse } from 'next/server';
import { adminDb, bearer, hashCode, newCode } from '@/lib/server';
// Creates (or replaces) the signed-in user's one-time-visible recovery code.
export async function POST(req: Request) {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ error: 'Server key missing (SUPABASE_SERVICE_ROLE_KEY)' }, { status: 500 });
    const a = adminDb(); const { data: { user } } = await a.auth.getUser(bearer(req));
    if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
    const code = newCode();
    const { error } = await a.from('recovery').upsert({ user_id: user.id, code_hash: hashCode(code, user.id), tries: 0, tries_at: new Date().toISOString() });
    if (error) return NextResponse.json({ error: 'Database: ' + error.message }, { status: 500 });
    return NextResponse.json({ code });
  } catch (e: any) { return NextResponse.json({ error: String(e?.message || e) }, { status: 500 }); }
}
