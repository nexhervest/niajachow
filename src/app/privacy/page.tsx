import { Top } from '@/components/ui';
import { SITE } from '@/lib/site';
export const metadata = { title: 'Privacy Policy — NiajaChow' };
export default function Privacy() {
  return <><Top /><div className="wrap legal" style={{ paddingTop: 16 }}><h1>Privacy Policy</h1><p><small>Last updated: December 2026</small></p>
    <p>{SITE.owner} operates NiajaChow and is responsible for your personal data, which we handle in line with the Nigeria Data Protection Act 2023.</p>
    <h2>What we collect</h2><ul><li><b>Everyone:</b> name, phone number, language, area, and a PIN (stored securely, never readable by us).</li><li><b>Customers:</b> delivery address, location you share, orders and ratings.</li><li><b>Vendors:</b> shop name and location, menu, bank account for payouts.</li><li><b>Riders:</b> legal name, NIN, vehicle registration number, guarantor details, and live location while you are online.</li></ul>
    <h2>Why we use it</h2><p>To process orders and deliveries, pay vendors, calculate fees, prevent fraud, verify riders, give support and improve the app. We do not sell your data.</p>
    <h2>Sensitive rider information</h2><p>NIN, vehicle registration number and guarantor details are visible only to authorised administrators, are never shown to customers, and are used only for verification and safety. We may use an authorised verification service to confirm a NIN, only with the rider’s consent.</p>
    <h2>Who sees what</h2><p>Customers see a rider’s first name, phone (for the delivery) and live location during an active order. Vendors see the customer’s name, phone and address for orders placed with them.</p>
    <h2>Keeping it safe and how long</h2><p>Access is restricted by role and administrators use 2-step login. We keep records as long as needed for accounts, accounting and legal duties, then delete or anonymise them.</p>
    <h2>Your rights</h2><p>You can ask to see, correct or delete your data, or object to its use, by contacting us. You may also complain to the Nigeria Data Protection Commission.</p>
    <h2>Contact</h2><p>{SITE.phones.join(' / ')} · {SITE.email}</p></div></>;
}
