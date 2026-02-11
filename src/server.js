import express from "express";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Stripe from "stripe";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 4000);

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
if (!stripeSecretKey) {
  throw new Error("Missing STRIPE_SECRET_KEY");
}

const stripe = new Stripe(stripeSecretKey, {
  apiVersion: "2024-06-20",
});

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;
if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_KEY");
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false },
});

const CREDITS_PER_USD = 400;
const MIN_USD = 10;

const successHtml = readFileSync(join(process.cwd(), "src", "success.html"), "utf8");
const cancelHtml = readFileSync(join(process.cwd(), "src", "cancel.html"), "utf8");

function siteUrl(path = "") {
  const base = process.env.SITE_URL || "http://localhost:4000";
  return `${base}${path}`;
}

async function getOrCreateAccount({ platform, externalUserId, externalGuildId }) {
  const { data: identity, error: identityError } = await supabase
    .from("account_identities")
    .select("account_id")
    .eq("platform", platform)
    .eq("external_id", externalUserId)
    .maybeSingle();

  if (identityError) {
    throw new Error(`Identity lookup failed: ${identityError.message}`);
  }

  if (identity?.account_id) {
    return identity.account_id;
  }

  const { data: account, error: accountError } = await supabase
    .from("accounts")
    .insert({ type: "user", status: "active" })
    .select("id")
    .single();

  if (accountError || !account) {
    throw new Error(`Account create failed: ${accountError?.message}`);
  }

  const { error: identityInsertError } = await supabase
    .from("account_identities")
    .insert({
      account_id: account.id,
      platform,
      external_id: externalUserId,
      external_context: {
        guild_id: externalGuildId || null,
      },
    });

  if (identityInsertError) {
    throw new Error(`Identity create failed: ${identityInsertError.message}`);
  }

  const { error: balanceError } = await supabase
    .from("credit_balances")
    .insert({ account_id: account.id, balance: 0 });

  if (balanceError) {
    throw new Error(`Balance create failed: ${balanceError.message}`);
  }

  return account.id;
}

app.post("/api/webhooks/stripe", express.raw({ type: "application/json" }), async (req, res) => {
  const sig = req.headers["stripe-signature"];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return res.status(500).send("Missing STRIPE_WEBHOOK_SECRET");
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const md = session.metadata || {};
    if (md.kind === "external_credits_purchase") {
      const accountId = md.account_id;
      const credits = Number(md.credits || 0);
      const amountCents = Number(session.amount_total || 0);
      const referenceId = session.payment_intent || session.id;

      if (accountId && credits > 0 && referenceId) {
        const { error: ledgerError } = await supabase
          .from("credits_ledger")
          .insert({
            account_id: accountId,
            amount: credits,
            reason: "purchase",
            reference_id: String(referenceId),
            metadata: {
              provider: "stripe",
              session_id: session.id,
              payment_intent: session.payment_intent,
              amount_cents: amountCents,
              external_user_id: md.external_user_id || null,
              external_guild_id: md.external_guild_id || null,
            },
          });

        if (ledgerError) {
          if (ledgerError.code === "23505") {
            return res.json({ received: true });
          }
          return res.status(500).json({ error: ledgerError.message });
        }

        const { error: balanceError } = await supabase.rpc("increment_credit_balance", {
          p_account_id: accountId,
          p_amount: credits,
        });

        if (balanceError) {
          return res.status(500).json({ error: balanceError.message });
        }

        await supabase
          .from("payments")
          .update({ status: "confirmed", provider_payment_id: session.id })
          .eq("id", md.payment_id || "");

        await supabase
          .from("orders")
          .update({ status: "paid" })
          .eq("id", md.order_id || "");
      }
    }
  }

  res.json({ received: true });
});

app.use(express.json());

app.get("/success", (req, res) => {
  res.status(200).type("html").send(successHtml);
});

app.get("/cancel", (req, res) => {
  res.status(200).type("html").send(cancelHtml);
});

app.get("/api/credits/balance", async (req, res) => {
  try {
    const platform = String(req.query.platform || "");
    const externalUserId = String(req.query.external_user_id || "");
    if (!platform || !externalUserId) {
      return res.status(400).json({ error: "platform and external_user_id required" });
    }

    const { data: identity, error: identityError } = await supabase
      .from("account_identities")
      .select("account_id")
      .eq("platform", platform)
      .eq("external_id", externalUserId)
      .maybeSingle();

    if (identityError) {
      return res.status(500).json({ error: identityError.message });
    }

    if (!identity?.account_id) {
      return res.json({ credits: 0, account_id: null });
    }

    const { data: balance, error: balanceError } = await supabase
      .from("credit_balances")
      .select("balance")
      .eq("account_id", identity.account_id)
      .maybeSingle();

    if (balanceError) {
      return res.status(500).json({ error: balanceError.message });
    }

    return res.json({ credits: Number(balance?.balance ?? 0), account_id: identity.account_id });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Unexpected error" });
  }
});

app.post("/api/credits/checkout", async (req, res) => {
  try {
    const { platform, external_user_id, external_guild_id, usd } = req.body || {};
    if (platform !== "discord") {
      return res.status(400).json({ error: "Unsupported platform" });
    }
    if (!external_user_id) {
      return res.status(400).json({ error: "external_user_id required" });
    }
    const amountUsd = Number(usd);
    if (!Number.isFinite(amountUsd) || amountUsd < MIN_USD) {
      return res.status(400).json({ error: `Minimum purchase is $${MIN_USD}` });
    }

    const accountId = await getOrCreateAccount({
      platform,
      externalUserId: String(external_user_id),
      externalGuildId: external_guild_id ? String(external_guild_id) : null,
    });

    const amountCents = Math.round(amountUsd * 100);
    const credits = Math.round(amountUsd * CREDITS_PER_USD);

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        account_id: accountId,
        status: "pending",
        subtotal_cents: amountCents,
        currency: "usd",
      })
      .select("id")
      .single();

    if (orderError || !order) {
      return res.status(500).json({ error: orderError?.message || "Order create failed" });
    }

    const { data: payment, error: paymentError } = await supabase
      .from("payments")
      .insert({
        order_id: order.id,
        provider: "stripe",
        status: "pending",
        amount_cents: amountCents,
        currency: "usd",
      })
      .select("id")
      .single();

    if (paymentError || !payment) {
      return res.status(500).json({ error: paymentError?.message || "Payment create failed" });
    }

    const successUrl = process.env.STRIPE_SUCCESS_URL || siteUrl("/success");
    const cancelUrl = process.env.STRIPE_CANCEL_URL || siteUrl("/cancel");

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      success_url: successUrl,
      cancel_url: cancelUrl,
      line_items: [
        {
          price_data: {
            currency: "usd",
            unit_amount: amountCents,
            product_data: {
              name: `${credits} Credits`,
              description: `$${amountUsd} credits purchase`,
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        kind: "external_credits_purchase",
        platform: "discord",
        external_user_id: String(external_user_id),
        external_guild_id: external_guild_id ? String(external_guild_id) : "",
        account_id: accountId,
        order_id: order.id,
        payment_id: payment.id,
        credits: String(credits),
        usd: String(amountUsd),
      },
    });

    await supabase
      .from("payments")
      .update({ provider_payment_id: session.id })
      .eq("id", payment.id);

    return res.json({ url: session.url, order_id: order.id, account_id: accountId });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Unexpected error" });
  }
});

app.listen(port, () => {
  console.log(`credit-endpoint listening on port ${port}`);
});
