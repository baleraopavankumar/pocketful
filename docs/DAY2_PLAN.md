# Pocketful: plan (Day 2)

## The idea
Pocketful is a monthly snack box built around the two reasons people don't subscribe.

**"I don't know if I'll like it."** Before paying anything, the visitor tunes four taste dials (sweet, salty, spicy, crunch) and watches their exact box rebuild live, each snack showing a match score. An AI "Snack Sommelier" lets them describe a mood in plain words ("late-night coding, spicy and crunchy") and turns the dials for them. They can swap any snack and set dietary needs. A 5-snack Taster plan keeps the first step small.

**"I don't want to be stuck."** There is no account to create or forget. After subscribing, each person gets one private link where they can skip a month (and undo it), pause for 1 to 3 months, or cancel in one tap. They can come back just as easily. The landing page links to a live demo of this page so a visitor can try the exit before they enter.

## What I'll build
- Landing page (mobile first, my own design and brand: Pocketful), with the taste dials and the AI Sommelier
- Subscribe flow saved to MongoDB
- Manage page: skip, pause, cancel
- Password-protected admin page: subscriber list, filters, each person's choices
- Sample data throughout: 18 snacks, 28 subscribers

## Stack
Node.js + Express, MongoDB (Atlas), vanilla JS front end, Claude API for the Sommelier (with a fallback so it never breaks), hosted on Render.

## Where AI adds something
Not a chatbot bolted on: it translates free-text moods into the same taste dials the visitor already understands, and the result is verified against the real catalogue and dietary filters before anything is shown.
