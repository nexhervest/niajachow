import Link from 'next/link';
import { SITE } from '@/lib/site';
export default function Footer() {
  return <footer className="foot"><div className="wrap">
    <div className="flinks"><Link href="/kitchens">Kitchens</Link><Link href="/help">Help &amp; feedback</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link></div>
    <p>📞 <a href={`tel:${SITE.phones[0]}`}>{SITE.phones[0]}</a> · <a href={`tel:${SITE.phones[1]}`}>{SITE.phones[1]}</a><br />✉️ <a href={`mailto:${SITE.email}`}>{SITE.email}</a></p>
    <p><a href={SITE.wa()} target="_blank" rel="noreferrer">WhatsApp</a> · <a href={SITE.tiktok} target="_blank" rel="noreferrer">TikTok {SITE.tiktokName}</a> · <a href={SITE.facebook} target="_blank" rel="noreferrer">Facebook</a></p>
    <small>© {SITE.year} NiajaChow · Powered by <b>{SITE.owner}</b></small></div></footer>;
}
