import { NextResponse } from 'next/server';
import { randomInt } from 'crypto';
import { adminDb, bearer } from '@/lib/server';
// Customer-care reset: admin verifies the person (NIN name, guarantor call, recent orders), then gets a temporary PIN to give them.
export async function POST(req: Request) {
  const a = adminDb(); const { data: { user } } = await a.auth.getUser(bearer(req));
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  const { data: me } = await a.from('profiles').select('role,approved').eq('id', user.id).maybeSingle();
  if (!me || me.role !== 'admin' || !me.approved) return NextResponse.json({ error: 'Not allowed' }, { status: 403 });
  const { phone } = await req.json();
  const { data: t } = await a.from('profiles').select('id,role,name').eq('phone', phone).maybeSingle();
  if (!t) return NextResponse.json({ error: 'No user with that phone' }, { status: 404 });
  if (t.role === 'admin') return NextResponse.json({ error: 'Admin accounts cannot be reset here' }, { status: 403 });
  const pin = String(randomInt(100000, 999999));
  const { error } = await a.auth.admin.updateUserById(t.id, { password: pin });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await a.from('audit_log').insert({ actor: user.id, action: 'pin_reset', target: phone });
  return NextResponse.json({ pin, name: t.name });
}
