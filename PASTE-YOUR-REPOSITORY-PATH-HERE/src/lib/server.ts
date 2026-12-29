import { createClient } from '@supabase/supabase-js';
import { createHmac, randomBytes } from 'crypto';
export const adminDb = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
export const newCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const s = Array.from(randomBytes(10)).map(x => A[x % 32]).join(''); return s.slice(0, 5) + '-' + s.slice(5); };
export const hashCode = (c: string, uid: string) => createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!).update(uid + c.replace(/-/g, '').toUpperCase()).digest('hex');
export const bearer = (req: Request) => (req.headers.get('authorization') || '').replace('Bearer ', '');
