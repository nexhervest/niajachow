'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from './sb';
export type Profile = { id: string; role: 'customer' | 'vendor' | 'rider' | 'admin'; name: string; phone: string; lang: string; area: string | null; approved: boolean; is_super?: boolean; city_id?: string | null; avatar_url?: string | null; suspended?: boolean };
// Approximate centre of each area; adjust if you like.
export const AREAS: Record<string, [number, number]> = {"Bodija": [7.43, 3.915], "UI / Agbowo": [7.444, 3.9], "Sango": [7.42, 3.907], "Samonda": [7.433, 3.9], "Ojoo": [7.46, 3.905], "Sasa": [7.435, 3.937], "Akobo": [7.423, 3.958], "Idi-Ape": [7.425, 3.942], "Jericho": [7.414, 3.894], "Mokola": [7.4, 3.895], "Agodi": [7.401, 3.906], "Agodi Gate": [7.399, 3.912], "Oke Ado": [7.384, 3.896], "Dugbe": [7.391, 3.887], "Iyaganku": [7.393, 3.885], "Eleyele": [7.405, 3.86], "Basorun": [7.42, 3.865], "Ajibode": [7.455, 3.88], "Mapo / Oja Oba": [7.386, 3.906], "Oje": [7.391, 3.916], "Beere": [7.379, 3.924], "Total Garden": [7.393, 3.91], "Dandaru": [7.395, 3.919], "Ring Road": [7.366, 3.877], "Molete": [7.364, 3.893], "Challenge": [7.347, 3.879], "Iyana Church": [7.352, 3.865], "Oluyole": [7.338, 3.87], "Apata": [7.33, 3.88], "Iwo Road": [7.402, 3.945], "Egbeda": [7.391, 3.978], "Ologuneru": [7.355, 3.835], "Moniya": [7.505, 3.946]};
export const CENTER: [number, number] = [7.39, 3.91];
export const areaCoords = (n: string): [number, number] | null => { const k = Object.keys(AREAS).find(a => a.toLowerCase() === n.trim().toLowerCase()); return k ? AREAS[k] : null; };
export const naira = (n: number) => '₦' + Math.round(n).toLocaleString('en-NG');
export const phoneOk = (p: string) => /^0[789][01]\d{8}$/.test(p);
// Same formula as the database (the database is the one that really charges): road km = straight line x 1.3
export const km = (a: [number, number], b: [number, number]) => { const r = (x: number) => x * Math.PI / 180; const h = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)) * 1.3; };
export const fee = (k: number) => Math.max(500, Math.round((300 + 150 * k) / 50) * 50);
export const kindIcon = (k: string) => k === 'bakery' ? '🥖' : k === 'grill' ? '🔥' : '🍲';
export const home = (r: string) => ({ customer: '/', vendor: '/vendor', rider: '/rider', admin: '/admin' } as Record<string, string>)[r] || '/';
export function useMe(need?: string) {
  const r = useRouter();
  const [me, setMe] = useState<Profile | null | undefined>(undefined);
  const load = useCallback(async () => {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { setMe(null); return; }
    const { data } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    setMe((data as Profile) || null);
  }, []);
  useEffect(() => { load(); const { data: s } = sb.auth.onAuthStateChange(() => { load(); }); return () => s.subscription.unsubscribe(); }, [load]);
  useEffect(() => { if (!need) return; if (me === null) r.replace(need === 'admin' ? '/ops' : '/join?login=1'); else if (me && me.role !== need) r.replace(home(me.role)); }, [me, need, r]);
  return me;
}
export function usePoll(f: () => void | Promise<void>, ms: number, dep: unknown[] = []) {
  useEffect(() => { f(); const i = setInterval(f, ms); return () => clearInterval(i); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dep);
}

export const findArea = (areas: { name: string; lat: number; lng: number }[], n: string): [number, number] | null => { const a = areas.find(x => x.name.toLowerCase() === n.trim().toLowerCase()); return a ? [a.lat, a.lng] : null; };
