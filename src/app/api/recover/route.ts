import { NextResponse } from 'next/server';
import { adminDb, hashCode, newCode } from '@/lib/server';
import { timingSafeEqual } from 'crypto';
// Free PIN reset using the recovery code shown at sign-up. Max 5 wrong tries per hour.
export async function POST(req: Request) {
  const { phone, code, pin } = await req.json();
  const bad = NextResponse.json({ error: 'Wrong phone or recovery code' }, { status: 400 });
  if (!/^0[789][01]\d{8}$/.test(phone || '') || !/^\d{6}$/.test(pin || '') || !code) return bad;
  const a = adminDb();
  const { data: p } = await a.from('profiles').select('id,role').eq('phone', phone).maybeSingle();
  if (!p || p.role === 'admin') return bad;
  const { data: r } = await a.from('recovery').select('*').eq('user_id', p.id).maybeSingle();
  if (!r) return bad;
  const fresh = Date.now() - new Date(r.tries_at).getTime() > 3600_000;
  if (!fresh && r.tries >= 5) return NextResponse.json({ error: 'Too many tries. Please call customer care.' }, { status: 429 });
  const ok = (() => { const x = Buffer.from(hashCode(code, p.id)), y = Buffer.from(r.code_hash); return x.length === y.length && timingSafeEqual(x, y); })();
  if (!ok) { await a.from('recovery').update({ tries: fresh ? 1 : r.tries + 1, tries_at: fresh ? new Date().toISOString() : r.tries_at }).eq('user_id', p.id); return bad; }
  const { error } = await a.auth.admin.updateUserById(p.id, { password: pin });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const next = newCode();
  await a.from('recovery').update({ code_hash: hashCode(next, p.id), tries: 0 }).eq('user_id', p.id);
  return NextResponse.json({ code: next });
}
