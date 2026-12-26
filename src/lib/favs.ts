'use client';
import { useEffect, useState } from 'react';
// Favourite kitchens are saved on the phone (works without login).
export function useFavs() {
  const [favs, setF] = useState<string[]>([]);
  useEffect(() => { try { setF(JSON.parse(localStorage.getItem('nc_favs') || '[]')); } catch { /* ignore */ } }, []);
  const toggle = (id: string) => setF(f => { const n = f.includes(id) ? f.filter(x => x !== id) : [...f, id]; localStorage.setItem('nc_favs', JSON.stringify(n)); return n; });
  return { favs, toggle };
}
