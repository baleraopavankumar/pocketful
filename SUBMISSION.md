# Pocketful assignment submission

- **Live site:** https://pocketful-y81r.vercel.app
- **Admin page:** https://pocketful-y81r.vercel.app/admin (password is configured separately; do not publish it in this repository)
- **Repository:** https://github.com/baleraopavankumar/pocketful

## Idea

Pocketful helps visitors choose snacks they are more likely to enjoy with four taste dials, dietary filters, live snack matching, and swaps. Subscribers can preview their box before signing up. A private manage link lets them skip, pause, or cancel without an account, so the subscription does not feel like a trap.

## Tools and implementation

The site uses Node.js, Express, MongoDB Atlas with Mongoose, and plain HTML/CSS/JavaScript. It is hosted on Vercel and the source is on GitHub. Subscriber details and snack choices are stored in MongoDB; payments are intentionally not collected. The project includes an original AI-assisted SVG hero illustration at `public/img/hero-ai.svg`.

The Snack Sommelier has a Claude API integration and a keyword fallback. **Live Claude responses still require `ANTHROPIC_API_KEY` in Vercel Production; without it, the fallback runs and the live-AI assignment requirement is not yet met.**

## What failed

The first Vercel runtime failed because the required production environment variables were missing. `ADMIN_PASSWORD` and `MONGODB_URI` were added in Vercel, then the production deployment was redeployed and verified. No real payment integration was needed for the assignment.

## What I would add next

Configure the Anthropic API key for live AI responses, then add real payment processing and shipment reminders.
