'use client';
import { useEffect, useRef, useState } from 'react';
// Repeating "ring" while active. Browsers only allow sound after a tap, so the user turns it on once.
export function useRing(active: boolean) {
  const [on, setOn] = useState(false); const ctx = useRef<AudioContext | null>(null);
  const beep = () => { const c = ctx.current; if (!c) return; [0, 0.25, 0.5].forEach(t => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; g.gain.value = 0.3; o.connect(g); g.connect(c.destination); o.start(c.currentTime + t); o.stop(c.currentTime + t + 0.15); }); navigator.vibrate?.(300); };
  const enable = () => { ctx.current ??= new (window.AudioContext || (window as any).webkitAudioContext)(); ctx.current.resume(); setOn(true); beep(); };
  useEffect(() => { if (!on || !active) return; beep(); const i = setInterval(beep, 3000); return () => clearInterval(i); }, [on, active]); // eslint-disable-line
  return { on, enable };
}
