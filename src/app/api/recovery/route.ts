import { NextResponse } from 'next/server';
import { adminDb, bearer, hashCode, newCode } from '@/lib/server';
// Creates (or replaces) the signed-in user's one-time-visible recovery code.
export async function POST(req: Request) {
  const a = adminDb(); const { data: { user } } = await a.auth.getUser(bearer(req));
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  const code = newCode();
  await a.from('recovery').upsert({ user_id: user.id, code_hash: hashCode(code, user.id), tries: 0, tries_at: new Date().toISOString() });
  return NextResponse.json({ code });
}
