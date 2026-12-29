# NiajaChow — Setup & launch guide (v2)

## A. One-time setup (about 1 hour)
1. **Supabase** (supabase.com): create a project (region near Nigeria, e.g. Frankfurt/London).
2. **SQL Editor** → paste ALL of `supabase/schema.sql` → Run. (Optional test shops: `supabase/seed.sql`. Delete before launch.)
   If you ran the old v1 file already, run only `supabase/upgrade_v2.sql` instead.
3. **Authentication → Providers → Email**: turn OFF "Confirm email". Also check **Authentication → MFA**: TOTP (authenticator app) must be enabled.
4. **Project Settings → API**: copy Project URL, anon key and **service_role key** into `.env.local` (see `.env.example`). The service_role key is SECRET: only in `.env.local` and Vercel, never in the app code or GitHub.
5. `npm install` → `npm run dev` → http://localhost:3000
6. **Create the super admin:** Supabase → Authentication → Users → *Add user* → email `adboei@yahoo.com`, a long strong password, tick "Auto confirm". Then SQL Editor:
   `update profiles set role='admin', is_super=true, approved=true where id=(select id from auth.users where email='adboei@yahoo.com');`
7. Open **/ops** (hidden staff login, not linked anywhere) → log in → scan the QR with Google/Microsoft Authenticator → you are in /admin. Super-admin powers only work after this 2-step login.
8. In /admin → Settings: set your bank account (riders pay you here), WhatsApp number, cash limit (20000) and NIN fee (300).
9. **Deploy:** GitHub → vercel.com → import → add the 3 env vars (URL, anon key, service role key) → Deploy.

## A2. Upgrading an existing database (v3)
If you already ran schema.sql (v1+v2) and grants, run ONLY `supabase/upgrade_v3.sql` once. It adds: cities & areas (Ibadan is created automatically), reports, pay-on-delivery blocking, trending, kitchen profiles, and renames the Rice category to Spooned.
**Adding a new city (e.g. Osogbo):** /admin → "Cities & areas" → type city and state → tap "Use my location as the city centre" while you are there → Add city → tap Areas → add areas (tap "I am in this area now" while standing in each) → tap **Show** to make the city visible to customers. Vendors and riders choose their city when they register.

## A3. Upgrading the database step by step (each file ONCE, in order)
Run in Supabase SQL Editor: `supabase/upgrade_v3.sql` (cities, reports, kitchens), then `upgrade_v4.sql` (photos, notifications, analytics), then `upgrade_v5.sql` (saved addresses, home banner). If a file says "already exists", you already ran it: skip to the next one.
Photos are stored in Supabase Storage (bucket `photos`, created by v4). Images are shrunk on the phone before upload.

## A4. Something not working? Open /status
Open `your-site-address/status`. It shows which keys or database parts are missing and which upgrade file to run. Then run `supabase/upgrade_v6.sql` once (Street food & grills type + the check used by /status).

## B. Money flow (v2)
- Rider collects food + delivery from the customer.
- Rider owes NiajaChow = food money + your 15% of the delivery fee (+ ₦300 NIN fee after first delivery). Rider keeps 85% of the delivery fee.
- At ₦20,000 owed, the rider cannot pick up new jobs. They pay your account, tap "I have paid", you tap "Confirm received" → unlocked.
- Vendors are paid the food value of delivered orders: /admin → "Vendors to pay" shows bank details and a "Mark paid" button.

## C. Free login recovery
- Sign-up shows a one-time **recovery code** (screenshot it). /reset uses phone + code + new PIN (5 tries/hour).
- No code? Admin → "Reset a PIN" gives a temporary PIN after you verify the person by phone.
- No SMS/WhatsApp/face-check costs for now.

## D. Rider approval (you, the super admin)
Rider submits NIN, name, bike reg. number, guarantor → /admin shows it (NIN masked until you tap Show/Copy) → confirm on Arewa Gate → call guarantor → Approve. Customers never see these.

## E. Before launch (important)
- Have a **Nigerian lawyer** review /terms and /privacy (drafts only) and confirm Arewa Gate is an authorised NIN channel.
- Check with an accountant about holding vendor/rider money.
- Test everything on real phones Dec 22–23: order → accept → ready → pick up → delivered → rate → rider pays → admin confirms → vendor paid.
- This was built and compiles, but is **not yet tested against a live Supabase project**.
- Contact details are in `src/lib/site.ts` (brand "Bolgreen"; email/TikTok are as you gave them: Bolgren84).
- Notifications: bell + repeating ring sound work while the app is open (vendors/riders tap 'Turn on sound' once). Push alerts when the app is CLOSED are not built yet (next step, needs extra keys).
- Not built yet: grocery stores (planned January), WhatsApp/SMS codes, face match, Paystack online payment, vendor photos, push notifications.
