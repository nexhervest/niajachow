# NiajaChow
Food delivery marketplace for Nigerian cities (Next.js 15 + Supabase). Powered by Bolgreen.

## Run on your computer
1. `npm install`
2. Create `.env.local` (never upload this file) with:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`  (secret, server only)
3. `npm run dev` → http://localhost:3000

## Database
Run `supabase/schema.sql` once in the Supabase SQL Editor (new project). Upgrading an old one: see `LAUNCH.md`.

## Deploy (test launch)
1. Put this folder on GitHub as a PRIVATE repository.
2. Import the repository on Netlify (or another host that allows commercial use on its free plan).
3. Add the three environment variables above in the host's settings, then deploy.
4. Open the site address on a phone and choose "Add to Home Screen".
