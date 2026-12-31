# New Year Together 2027 🎆

A private, password-protected New Year celebration for two people: a live Myanmar-time countdown, cinematic midnight reveal, shared fireworks, a rotating color challenge, party chat, and a private wish wall.

## The private room

The app is designed for **two invited people**. Both open the same website and enter the same invitation password. The password is checked by the Supabase Edge Function; it is never stored in the browser bundle or GitHub repository.

After a successful check, Supabase Auth creates a session for the private couple account. The room uses a private Realtime channel and database Row Level Security. The app admits two active room participants and turns away additional participants.

### Configure the invitation password

1. Open the [NewYearTogether Supabase project](https://supabase.com/dashboard/project/kfjgkldgnnryubapuzxt).
2. Open **Edge Functions → Secrets** (or [Function Secrets](https://supabase.com/dashboard/project/kfjgkldgnnryubapuzxt/functions/secrets)).
3. Add a secret:
   - **Name:** `PARTY_INVITE_PASSWORD`
   - **Value:** choose a strong passphrase that you share only with your girlfriend.
4. Save the secret. Do not put this password in GitHub, source code, a public message, or the browser's environment variables.

The `party-gate` Edge Function is already deployed. It validates the passphrase server-side and issues a one-time Supabase Auth login token. It creates the shared couple account automatically the first time the correct password is used; no email is sent.

### Database and Realtime security

The current database migration is already applied to the connected project. For a fresh project, run [supabase/schema.sql](supabase/schema.sql) in the Supabase SQL Editor.

The wish wall is accessible only to the authenticated couple account. Realtime Broadcast and Presence are limited to the private topic `new-year-together-2027-private`.

For stricter project-wide privacy, open **Realtime → Settings** in Supabase and turn **Allow public access to channels** off. The app already connects using a private channel and the required authorization policies.

### Invite your girlfriend

1. Share the website link: [New Year Together 2027](https://lucas-keyfields.github.io/New-year/).
2. Send her the invitation passphrase privately.
3. You both enter the same passphrase and choose your own nicknames.
4. Use the **Invite her** button in the site to copy the website link again.

The room is intended for two simultaneous people. Do not share the password publicly; anyone who receives it can attempt to enter.

## Features

- Countdown to January 1, 2027 at 00:00 in Asia/Yangon (UTC+06:30).
- Automatic midnight fireworks and a New Year reveal.
- Shared interactive fireworks and party chat.
- A color challenge that changes every 20 seconds: matching the target earns 5 points; other colors earn 1 point.
- A live two-person leaderboard.
- A private wish wall stored in PostgreSQL.

**Game integrity note:** scores are casual, client-reported points, not tamper-proof competition results. Personal totals are stored in each visitor's browser; the live leaderboard represents current room participants.

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm install
cp .env.example .env
npm run dev
```

The `.env` file needs the Supabase URL and publishable key from the project's Connect dialog. The password gate calls the deployed `party-gate` Edge Function. Local Supabase secrets belong in `supabase/functions/.env`, which is ignored by Git.

## Deploy

GitHub Actions builds and deploys the site to GitHub Pages when changes are pushed to `main`.

- [Website](https://lucas-keyfields.github.io/New-year/)
- [Repository](https://github.com/Lucas-Keyfields/New-year)
- [Supabase project](https://supabase.com/dashboard/project/kfjgkldgnnryubapuzxt)

The Pages workflow uses the project's browser-safe publishable key. Never put a Supabase secret/service-role key in frontend code.

## Scripts

- `npm run dev` — local development server
- `npm run build` — production build
- `npm run preview` — preview the production build
- `npm run typecheck` — TypeScript check
