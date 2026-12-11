# Pocketful

A monthly snack box that **lets you taste before you commit** and **never traps you**.

Built for the Carbiforce snack-subscription assignment. Node.js, Express, MongoDB, and plain HTML/CSS/JS on the front end (no framework, no template).

## The two problems, and how the site answers them

| Why people don't subscribe | What Pocketful does |
|---|---|
| "I don't know if I'll like the snacks" | **Taste Dials**: four sliders (sweet, salty, spicy, crunch) rebuild the visitor's box live, with a match % on every snack. **AI Snack Sommelier**: describe a mood in plain words and Claude turns the dials for you. Swap any snack, set dietary filters, and start with a 5-snack Taster box. |
| "I don't want to be stuck" | **One private manage link** (no account, no password): **skip** a month (with undo), **pause** 1 to 3 months (auto-restarts), or **cancel** in one tap (with a come-back button). A demo account is linked from the landing page so anyone can try it. |

## Features checklist (from the brief)

- [x] Landing page, hand-designed, mobile first (sticky summary bar on phones)
- [x] Interactive experience: Taste Dials + live box with swaps
- [ ] Live AI feature: Snack Sommelier uses Claude when `ANTHROPIC_API_KEY` is configured; otherwise the keyword fallback is active.
- [x] Image made with AI: see "Your AI image" below
- [x] Subscribe flow saved to MongoDB
- [x] Skip / pause / cancel page
- [x] Password-protected admin page with subscribers and their choices
- [x] Sample data: 18 snacks, 28 subscribers (mixed active, paused and cancelled)

## How the AI feature works (and why it is safe)

1. The visitor types a mood. The server sends it to the Anthropic Messages API with the pantry as context and asks for JSON: four dial values plus a short note.
2. The reply is **never trusted blindly**. Dials are clamped to 0-5, then the *same* matcher used everywhere else builds the box from the real database. The AI can't invent a snack or break a dietary filter.
3. If there is no API key, the API is slow, or it errors, a keyword-based fallback answers instead, and the UI labels it "Smart match" rather than "AI". The feature degrades, it doesn't break.
4. The note is rendered as text (never HTML), and the mood is passed as a user message, not mixed into the system prompt.

## Project structure

```
public/shared/matcher.js taste-matching logic, used by BOTH server and browser (one source of truth)
src/
  server.js           boot: connect DB, seed if empty, listen
  app.js              express app, security headers (CSP), static files
  config.js           environment variables
  plans.js            plans and prices
  models/             Snack, Subscriber (Mongoose)
  routes/
    public.js         GET snacks/plans, POST subscribe
    ai.js             POST sommelier
    manage.js         GET/PATCH a subscription by private token
    admin.js          login, stats, subscriber list, CSV export
  lib/
    dates.js          shipping calendar (5th of each month, 3-day lock)
    auth.js           signed, HttpOnly admin cookie
    http.js           validation helper + error handler
  seed/               sample snacks and subscribers
public/               index / manage / admin pages, css, js, images
test/                 matcher + date logic tests (node:test, zero extra deps)
```

## Run it locally

```bash
npm install
cp .env.example .env        # then edit MONGODB_URI and ADMIN_PASSWORD
npm run dev                 # http://localhost:3000
```

The first start fills an empty database with sample data automatically. `npm run seed` wipes and refills it. `npm test` runs the unit tests.

## Deploy: MongoDB Atlas + Vercel

1. **Database**: use the existing Atlas cluster and the `pocketful` database. Ensure the `pocketful-app` database user has `readWrite` access to that database. Atlas Network Access must allow Vercel connections; for a quick assignment deployment, `0.0.0.0/0` works but allows connections from any IP.
2. **Code**: push this repository to GitHub.
3. **Host**: create a project on [Vercel](https://vercel.com), import `baleraopavankumar/pocketful`, and deploy from the repository root. Vercel detects the Express app and serves the files in `public/` as static assets.
4. **Environment variables**: add `MONGODB_URI`, `ADMIN_PASSWORD`, and optionally `ANTHROPIC_API_KEY` and `SESSION_SECRET` in the Vercel project settings for Production. The MongoDB connection string should use the `pocketful` database. Never commit real values to GitHub.
5. **Deploy**: redeploy after adding environment variables. The first request connects to Atlas and seeds the sample data only if the collections are empty.

### Environment variables

| Name | Required | Purpose |
|---|---|---|
| `MONGODB_URI` | yes | Atlas connection string for the `pocketful` database |
| `ADMIN_PASSWORD` | yes (in production) | Password for `/admin` |
| `ANTHROPIC_API_KEY` | no | Turns on the live AI Sommelier. Without it the smart fallback answers. |
| `ANTHROPIC_MODEL` | no | Defaults to `claude-haiku-5-5` |
| `SESSION_SECRET` | no | Signs the admin cookie (defaults to a key derived from the password) |
| `AUTO_SEED` | no | `false` disables first-boot sample data |

## Your AI image

The hero includes an original AI-assisted vector illustration at **`public/img/hero-ai.svg`**. The browser loads it automatically. If you later make a raster hero image with an image-generation tool, save it as **`public/img/hero-ai.jpg`** (about 1200 px wide, under 300 KB if possible); it takes precedence over the SVG. Describe the asset accurately in your submission note and mention the tool and prompt for any generated image.

## Demo accounts

- **Subscriber demo**: `/manage?token=demo-pocketful` (always active, with a *Reset the demo* button)
- **Admin**: `/admin`, using the `ADMIN_PASSWORD` you set

## API summary

| Method | Path | Notes |
|---|---|---|
| GET | `/api/snacks`, `/api/plans` | catalogue |
| POST | `/api/subscribe` | validated with zod, rate limited, honeypot, server rebuilds the box |
| POST | `/api/ai/sommelier` | rate limited, AI with fallback |
| GET / PATCH | `/api/manage/:token` | actions: `skip`, `undo-skip`, `pause`, `resume`, `cancel`, `reactivate` |
| POST | `/api/admin/login`, `/logout` | login is rate limited |
| GET | `/api/admin/subscribers`, `/stats`, `/export.csv` | cookie required |

## Design decisions worth explaining

- **One matcher, two runtimes.** `public/shared/matcher.js` runs in the browser (instant feedback) and on the server (validation, seeding). The box a visitor previews is the box we save.
- **Never trust the browser.** On subscribe, the server keeps only the visitor's valid, diet-safe picks and rebuilds the rest, so a tampered request still produces a valid box.
- **No accounts.** A 128-bit random token in a private link is the "login". Simpler for users, and it removes passwords from the threat model.
- **No cron job.** Pauses end and ship dates roll forward lazily (`reconcile` in `lib/dates.js`) whenever a subscription is read.
- **Security basics**: Helmet with a strict CSP, `textContent`-only rendering (no `innerHTML` with user data), rate limits, timing-safe password compare, signed HttpOnly SameSite cookie, CSV-injection protection on export.

## Ideas for next

Real payments (Razorpay), email/WhatsApp reminders before each lock date, a per-snack rating after each box that feeds back into the dials, and a gifting flow.
