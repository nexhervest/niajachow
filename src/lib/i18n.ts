'use client';
import { useSyncExternalStore } from 'react';
import dict from './dict.json';
const D = dict as unknown as Record<string, Record<string, any>>;
export const LG: [string, string][] = [['en', 'English'], ['pcm', 'Pidgin'], ['yo', 'Yorùbá'], ['ig', 'Igbo'], ['ha', 'Hausa']];
let lang = 'en';
const subs = new Set<() => void>();
if (typeof window !== 'undefined') { const s = localStorage.getItem('nc_lang'); if (s && D[s]) lang = s; }
export const setLang = (l: string) => { lang = l; localStorage.setItem('nc_lang', l); subs.forEach(f => f()); };
export function useT() {
  const l = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => lang, () => 'en');
  const t = (k: string): any => D[l][k] ?? D.en[k] ?? k;
  return { l, t };
}
