# kainat.md

## What this project is
This is a small service that lets Discord users buy credits with Stripe.
Credits are stored in a clean database structure so we can grow later
(Discord now, Telegram or other platforms later) without breaking anything.

## The big idea
- A user clicks a button in Discord.
- The button opens Stripe Checkout inside Discord’s in-app browser.
- Stripe finishes the payment.
- Our webhook receives the payment event and adds credits.

## Why the database is future-proof
We split things into clear parts:
- **accounts**: the real owner of credits (a person or a guild).
- **account_identities**: how that account appears on each platform (Discord ID, etc.).
- **credit_balances**: the current credit balance.
- **credits_ledger**: a full history of every credit change (for audit and safety).
- **orders + payments**: every purchase is recorded.

This means we can add new platforms or new products later without breaking old data.

## How credits are calculated
- $1 = 400 credits
- Minimum purchase is $10
- People can buy any amount above that

## The main endpoints
- `POST /api/credits/checkout` ? creates a Stripe Checkout link
- `POST /api/webhooks/stripe` ? Stripe calls this when payment succeeds

## What “pay inside Discord” means
Discord does not allow card payment directly in chat.
The best experience is opening Stripe Checkout inside Discord’s in-app browser.
That feels like “inside Discord” and works safely.

## What happens after payment
1. Stripe says “payment complete” to our webhook.
2. We add a row to the credits ledger (history).
3. We update the user’s credit balance.

## Where the SQL lives
`supabase/migrations/0001_init.sql`
Run this in the Supabase SQL editor once.

## Where the server lives
`src/server.js`
This is the API server that Discord and Stripe use.
