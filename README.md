# PR: The Movie

**Your Hevy training history, cut as a 30-second blockbuster trailer.**

Connect your Hevy account and the app turns your sets, reps and personal records into a vertical (9:16) Hollywood trailer: a rating card, "In a world…", your own studio logo, a montage that cuts faster and faster, your nemesis exercise, your week in numbers, a BRAAAM on your biggest progress, a threat from the muscle group you keep skipping, and end credits where your exercises are the cast. Press **Record MP4** and post it.

Built for **Hevy Labs 2026**, category **Funniest idea**. Independent companion app, not affiliated with or endorsed by Hevy.

## Three looks, one story

- **Blockbuster:** chrome and gold titles, lens flares, BRAAAM.
- **Arthouse:** black screen, small lowercase serif, silence, one low hum and single notes.
- **VHS 1986:** synthwave grid and sun, scanlines and tracking noise, gated drums and a saw-bass groove.

Story: studio logo, "in a world where everyone promises to start on Monday… one person is simply crushing it", the journey week by week, the nemesis that takes your reps (10… 9… 6.), silence, the breakthrough (your biggest progress), the muscle that never showed up as a sequel hook, title, credits.

## How the trailer is written

Everything comes from your own data (`public/js/analyze.js`):

| Scene | Data |
|---|---|
| Rating card | your highest logged RPE |
| In a world… | "…where one person is simply crushing it" |
| This week | workouts, kg, sets and time of the last 7 days, new personal bests or growth vs the week before |
| Studio card | your username, total hours, date of your first workout |
| Montage | real sets from your log, cut to an accelerating click track |
| Nemesis | the exercise with the most sets taken to RPE 9.5+ or failure |
| BRAAAM | your biggest progress: the exercise whose estimated 1RM grew most this week (reps for bodyweight). First week: growth inside the week. Nothing to compare yet: your heaviest set, labeled as such |
| Tagline | the major muscle group you trained longest ago, or never |
| Title | the BRAAAM exercise, "Part N" = how many sessions it appeared in |
| Photo | your newest workout photo, if you attached one in Hevy, color graded behind the opening |
| Credits | starring = most-trained exercise, stunt double = least-trained |

Warm-up sets never count.

## How it is made

- No framework, no build step. Canvas 2D for the picture, Web Audio for the score.
- The score is **100% synthesized** (`public/js/audio.js`): drones, booms, risers and the BRAAAM horn are oscillators and filtered noise. No samples, no licensing.
- The renderer is deterministic (`draw(ctx, t)`), so the same code plays live, records with MediaRecorder (MP4 where the browser supports it, otherwise WebM), and exports frames offline (`scripts/render.mjs`).
- Fonts: Oswald and Cormorant Garamond, SIL Open Font License, bundled.
- English and Russian (`?lang=ru`).

## Privacy

Read-only scopes (`read-workout`, `read-exercise`). Tokens are kept in an AES-256-GCM encrypted http-only cookie; the server has no database and stores no training data. The video is drawn and recorded in the user's own browser. Details in `public/privacy.html`.

## For judges: testing

1. Open the live link and press **Connect Hevy**, then approve on Hevy.
2. Your trailer loads with your own data. Press play (sound on).
3. Press **Record MP4** to get a file you can save or share.
4. No Hevy data yet? **Watch the demo** plays a clearly labeled sample athlete.

## Run it yourself

1. Create an OAuth app at developers.hevy.com/apps with scopes `read-workout` and `read-exercise`, redirect URI `https://<your-domain>/api/auth/callback`.
2. Import the repository in Vercel and set `HEVY_CLIENT_ID` and `HEVY_CLIENT_SECRET`. `APP_URL` and `SESSION_SECRET` are optional (see `.env.example`).
3. `npm test` runs the unit tests (Node 20+).

`node scripts/render.mjs renders --video` renders the demo trailer offline (needs `puppeteer-core`, a Chromium in `CHROME_PATH`, and ffmpeg).
