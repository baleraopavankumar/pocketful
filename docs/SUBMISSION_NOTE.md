# Submission note: Pocketful

**Live link:** <PASTE YOUR RENDER URL>
**Admin page:** <PASTE URL>/admin  ·  **Password:** <PASTE PASSWORD>
**Demo subscriber page:** <PASTE URL>/manage?token=demo-pocketful
**GitHub:** <PASTE REPO URL>

## How it solves the two problems

**"I don't know if I'll like the snacks."** Visitors build and preview their exact box before paying. Four taste dials rebuild it live with a match score on every snack. An AI Snack Sommelier turns a plain-language mood into dial settings. They can swap snacks, filter by diet, and start with a 5-snack Taster box.

**"I don't want to be stuck."** There's no account. Each subscriber gets a private link to skip a month (with undo), pause 1 to 3 months, or cancel in one tap, and can come back just as easily. The landing page links to a demo account so a visitor can try leaving before they join.

## Tools used
Node.js, Express 5, MongoDB Atlas + Mongoose, zod, Helmet, vanilla JS/CSS, Claude API (Haiku) for the Sommelier, GitHub Copilot for the original AI-assisted SVG hero illustration, and Render for hosting. I can explain and change every part of the code.

## What failed
<WRITE THIS HONESTLY AFTER YOU DEPLOY. Real examples to look for: Atlas network access blocking the first connection, the Render free tier sleeping on first load, a CSP rule blocking something, the AI reply not being valid JSON (that's why there's a fallback), the layout on a small phone.>

## What I'd add next
Real payments (Razorpay), email/WhatsApp reminders before each order lock date, per-snack ratings after each box that feed back into the taste dials, and gifting.
