# instruction.md

## Purpose
This endpoint lets external agents (Discord bots, backend services, etc.) sell credits to users using Stripe Checkout.
It stores purchases in the database and keeps a full ledger of every credit change.

## Base URL
Use your deployed API URL. Example:
- https://credit-endpoint.vercel.app

## Rules
- $1 = 400 credits
- Minimum purchase is $10
- Credits are tracked per Discord user

## Endpoint: Create Checkout
**POST** `/api/credits/checkout`

### Request body
```json
{
  "platform": "discord",
  "external_user_id": "1234567890",
  "external_guild_id": "9876543210",
  "usd": 10
}
```

### Response
```json
{
  "url": "https://checkout.stripe.com/...",
  "order_id": "...",
  "account_id": "..."
}
```

### How to use (Discord bot flow)
1. User runs `/buycredits usd:10` in Discord.
2. Your bot sends the request above to the endpoint.
3. The endpoint returns `url` (Stripe Checkout).
4. Your bot replies with a button linking to `url`.
5. User completes payment in Discord’s in-app browser.
6. Stripe webhook confirms and credits are added automatically.

## Stripe Webhook
**POST** `/api/webhooks/stripe`

Stripe sends `checkout.session.completed` here.
This webhook:
- Adds a row to `credits_ledger`
- Updates `credit_balances`
- Marks `orders` and `payments` as paid/confirmed

## Database Tables Used
- `accounts`
- `account_identities`
- `credit_balances`
- `credits_ledger`
- `orders`
- `payments`

## Quick test (cURL)
```bash
curl -X POST https://credit-endpoint.vercel.app/api/credits/checkout \
  -H "content-type: application/json" \
  -d "{\"platform\":\"discord\",\"external_user_id\":\"123\",\"external_guild_id\":\"456\",\"usd\":10}"
```

## Notes
- The agent (bot) does not need to run on Vercel.
- Only the API should be deployed.
- The bot can run anywhere and call the endpoint.
