# credit-endpoint

Discord-first external credits purchase service.

## What this repo provides
- Supabase SQL schema for a future-proof credits system.
- Stripe Checkout endpoint for Discord users.
- Stripe webhook that grants credits.
- Simple HTTP API designed for bots and external services.

## Core rules
- $1 = 400 credits
- Minimum purchase: $10
- Credits are tracked per Discord user.

## Quick start
1) Create the Supabase schema by running:
   - `supabase/migrations/0001_init.sql` in the Supabase SQL editor.
2) Copy `.env.example` to `.env` and fill values.
3) Install dependencies and run:
   - `npm install`
   - `npm run dev`

## Environment variables
See `.env.example` for the full list.

## API
### POST /api/credits/checkout
Creates a Stripe Checkout Session for a Discord user.

Request body:
```
{
  "platform": "discord",
  "external_user_id": "1234567890",
  "external_guild_id": "0987654321",
  "usd": 25
}
```

Response:
```
{
  "url": "https://checkout.stripe.com/...",
  "order_id": "...",
  "account_id": "..."
}
```

### POST /api/webhooks/stripe
Stripe webhook endpoint. Configure it in Stripe to receive:
- `checkout.session.completed`

## Success and cancel pages
The server serves simple pages for Stripe redirects:
- `GET /success`
- `GET /cancel`
You can customize the HTML in `src/success.html` and `src/cancel.html`.

## Discord UX
Use a Discord button that opens the Checkout URL in the in-app browser.
This feels like paying inside Discord without breaking platform rules.

## Notes
- Webhook idempotency is enforced by a unique ledger reference.
- The ledger is append-only. Balance is derived from ledger increments.
