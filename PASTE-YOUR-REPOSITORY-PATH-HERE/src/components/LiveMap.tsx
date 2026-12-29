'use client';
import { useEffect, useRef } from 'react';
export type Pt = { lat: number; lng: number; e: string; l?: string };
export default function LiveMap({ pts, onPick, noFit, center }: { pts: Pt[]; onPick?: (lat: number, lng: number) => void; noFit?: boolean; center?: [number, number] }) {
  const pick = useRef(onPick); pick.current = onPick;
  const el = useRef<HTMLDivElement>(null);
  const st = useRef<{ m: any; g: any; L: any } | null>(null);
  const draw = () => {
    const s = st.current; if (!s) return;
    s.g.clearLayers();
    pts.forEach(p => { const mk = s.L.marker([p.lat, p.lng], { icon: s.L.divIcon({ html: `<div class="pin">${p.e}</div>`, className: '', iconSize: [30, 30] }) }).addTo(s.g); if (p.l) mk.bindTooltip(p.l, { permanent: true, direction: 'bottom', offset: [0, 10] }); });
    if (pts.length && !noFit) s.m.fitBounds(s.L.latLngBounds(pts.map(p => [p.lat, p.lng])).pad(0.3), { maxZoom: 16 });
  };
  useEffect(() => {
    let dead = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (dead || !el.current || st.current) return;
      const m = L.map(el.current).setView(center || [7.39, 3.91], 12);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
      m.on('click', (e: any) => pick.current?.(e.latlng.lat, e.latlng.lng));
      st.current = { m, g: L.layerGroup().addTo(m), L }; draw();
    })();
    return () => { dead = true; st.current?.m.remove(); st.current = null; };
  }, []); // eslint-disable-line
  useEffect(draw, [pts]); // eslint-disable-line
  return <div ref={el} style={{ height: 320, margin: '10px 0' }} />;
}
