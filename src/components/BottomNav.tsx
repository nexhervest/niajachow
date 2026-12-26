'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMe } from '@/lib/app';
export default function BottomNav() {
  const p = usePathname(); const me = useMe();
  const show = ['/', '/kitchens', '/activity', '/help', '/profile'].includes(p) || p.startsWith('/kitchen/') || p.startsWith('/track/');
  useEffect(() => { document.body.classList.toggle('hasnav', show); }, [show]);
  if (!show) return null;
  const items: [string, string, string, boolean][] = [['/', '🏠', 'Home', p === '/'], ['/kitchens', '🔍', 'Search', p.startsWith('/kitchen')], [me ? '/activity' : '/join?login=1', '🧾', 'Orders', p === '/activity' || p.startsWith('/track')], ['/help', '🎧', 'Support', p === '/help'], ['/profile', me ? '🙂' : '👤', 'Profile', p === '/profile']];
  return <nav className="bnav">{items.map(([h, e, n, on]) => <Link key={n} href={h} className={on ? 'on' : ''}><span>{e}</span>{n}</Link>)}</nav>;
}
