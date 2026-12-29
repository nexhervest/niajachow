import type { Metadata, Viewport } from 'next';
import './globals.css';
import 'leaflet/dist/leaflet.css';
import { Splash } from '@/components/ui';
import Footer from '@/components/Footer';
import BottomNav from '@/components/BottomNav';
export const metadata: Metadata = { title: 'NiajaChow — Order food in Ibadan', description: 'Order food from vendors near you in Ibadan. Pay when it reaches you.', appleWebApp: { capable: true, title: 'NiajaChow', statusBarStyle: 'default' }, icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' } };
export const viewport: Viewport = { themeColor: '#075b35', width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@500;700;800&family=Manrope:wght@800&display=swap" /></head><body><Splash />{children}<Footer /><BottomNav /></body></html>;
}
