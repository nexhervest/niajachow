'use client';
import { useRef, useState } from 'react';
import { sb } from '@/lib/sb';
async function shrink(file: File, max = 900): Promise<Blob> {
  const bmp = await createImageBitmap(file); const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(b => r(b!), 'image/jpeg', 0.8));
}
export default function PhotoPick({ uid, kind, onDone, label, url, compact }: { uid: string; kind: string; onDone: (url: string) => void; label: string; url?: string | null; compact?: boolean }) {
  const ref = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; if (!f) return; setBusy(true); setErr('');
    try { const b = await shrink(f); const path = `${uid}/${kind}-${Date.now()}.jpg`; const { error } = await sb.storage.from('photos').upload(path, b, { contentType: 'image/jpeg' }); if (error) throw error; onDone(sb.storage.from('photos').getPublicUrl(path).data.publicUrl); }
    catch (x: any) { setErr(x.message || 'Upload failed'); }
    setBusy(false); e.target.value = '';
  };
  const input = <input ref={ref} type="file" accept="image/*" hidden onChange={pick} />;
  if (compact) return <><button className="mini o" disabled={busy} onClick={() => ref.current?.click()}>{busy ? '…' : label}</button>{input}</>;
  return <div className="photo">{url ? <img src={url} alt="" /> : <span>📷</span>}<div><button className="mini o" style={{ margin: 0 }} disabled={busy} onClick={() => ref.current?.click()}>{busy ? 'Uploading…' : label}</button>{err && <small className="err" style={{ display: 'block' }}>{err}</small>}</div>{input}</div>;
}
