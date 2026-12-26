'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { sb } from './sb';
export type City = { id: string; name: string; state: string; lat: number; lng: number };
export type Area = { id: string; name: string; lat: number; lng: number };
let cid = ''; const subs = new Set<() => void>();
if (typeof window !== 'undefined') cid = localStorage.getItem('nc_city') || '';
const setCid = (v: string) => { cid = v; localStorage.setItem('nc_city', v); subs.forEach(f => f()); };
export function useCity() {
  const id = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => cid, () => '');
  const [cities, setCities] = useState<City[]>([]); const [areas, setAreas] = useState<Area[]>([]);
  useEffect(() => { sb.from('cities').select('*').eq('active', true).order('name').then(({ data }) => setCities((data || []) as City[])); }, []);
  const city = cities.find(c => c.id === id) || cities[0];
  useEffect(() => { if (!city) return; sb.from('areas').select('*').eq('city_id', city.id).order('name').then(({ data }) => setAreas((data || []) as Area[])); }, [city?.id]); // eslint-disable-line
  return { cities, city, areas, setCity: setCid };
}
