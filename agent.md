# agent.md

POST /api/credits/checkout
Content-Type: application/json

Body:
{
  "platform": "discord",
  "external_user_id": "<USER_ID>",
  "external_guild_id": "<GUILD_ID>",
  "usd": 10
}

Response:
{
  "url": "https://checkout.stripe.com/...",
  "order_id": "...",
  "account_id": "..."
}

Use the returned url to send a button/link to the user.

GET /api/credits/balance?platform=discord&external_user_id=<USER_ID>

Response:
{
  "credits": 0,
  "account_id": "..."
}
