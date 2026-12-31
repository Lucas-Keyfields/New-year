# New Year Together 2027 🎆

A shared, browser-based New Year celebration: a live Myanmar-time countdown, a cinematic midnight reveal, interactive fireworks, a rotating color challenge with a live room leaderboard, realtime party chat, and a wall of wishes.

## Run locally

Requirements: Node.js 20 or newer.

```bash
npm install
cp .env.example .env
npm run dev
```

Open the local URL printed by Vite. The app works without Supabase in **solo preview mode**.

## Turn on the shared room

The UI becomes a shared realtime room when Supabase credentials are supplied.

1. Create a Supabase project.
2. Open your project's **Connect** dialog or **Settings → API Keys**, then copy the Project URL and public publishable key.
3. Put them in a local `.env` file using the names in `.env.example`.
4. Open the Supabase SQL Editor and run [supabase/schema.sql](supabase/schema.sql).
5. Restart the Vite dev server and open the same deployed URL on two devices to test.

The app uses one public room called `new-year-together-2027`. Realtime Presence shows who is online and shares slow-changing player score snapshots; Broadcast carries fireworks, score updates, and chat; the `wishes` table stores public wishes. The color challenge rotates every 20 seconds: matching the highlighted color earns 5 points, while any other color earns 1 point. Personal scores are saved in that visitor's browser; the live leaderboard includes players currently present in the room.

**Game integrity note:** this is a casual, anonymous party game, not a prize competition. Scores are client-reported over Realtime Broadcast and are not tamper-proof; browser storage keeps each visitor's personal total on that device. The leaderboard is a live-room scoreboard, not a permanent server-side ranking.\n\n**Security note:** the publishable key is intended for browser use. Never put a Supabase service-role key in frontend code. The included SQL grants anonymous visitors permission to read and add wishes; review and tighten the policies before using this for a large public audience.

## Deploy to GitHub Pages

This repository includes a GitHub Actions workflow in `.github/workflows/deploy.yml`.

1. Open the repository's **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
2. The Pages workflow is already configured with this project's browser-safe URL and Supabase publishable key. Supabase publishable keys are designed for public frontend use; never place a secret/service-role key in this workflow.
3. Push to `main`. The workflow builds and deploys the site.

The site URL will be `https://Lucas-Keyfields.github.io/New-year/` (GitHub Pages may take a few minutes to publish the first deployment).

## Celebration timing

The countdown targets **January 1, 2027 at 00:00 in Asia/Yangon (UTC+06:30)**. The target is stored as an absolute timestamp, so visitors in other time zones see the same instant. When the target passes, the experience switches to celebration mode automatically.

## Scripts

- `npm run dev` — local development server
- `npm run build` — production build
- `npm run preview` — preview the production build
- `npm run typecheck` — TypeScript check
