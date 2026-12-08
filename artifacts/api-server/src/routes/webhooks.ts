import { Router } from "express";
import { createHash } from "node:crypto";
import { db } from "@workspace/db";
import { usersTable, paymentsTable, couponsTable, couponRedemptionsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

const router = Router();

const PAID_STATUSES = [
  "paid",
  "approved",
  "completed",
  "aprovado",
  "pago",
  "purchase.approved",
  "subscription.active",
  "subscription.renewed",
];

const REVOKED_STATUSES = [
  "refunded",
  "chargeback",
  "canceled",
  "cancelled",
  "expired",
  "reembolsado",
  "estornado",
  "cancelado",
  "subscription.canceled",
  "subscription.expired",
];

// Default fallback amount (Completo VIP R$ 29,90 = 2990 cents) when payload omits amount.
const DEFAULT_AMOUNT_CENTS = 2990;
const SUBSCRIPTION_PERIOD_MS = 31 * 24 * 60 * 60 * 1000;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function extractEmail(body: Record<string, unknown>): string | null {
  const data = asRecord(body["data"]);
  const customer = asRecord(body["customer"] ?? data["customer"]);
  const client = asRecord(body["client"] ?? data["client"]);
  const buyer = asRecord(body["buyer"] ?? data["buyer"]);
  const candidates: unknown[] = [
    body["email"],
    body["customer_email"],
    data["email"],
    data["customer_email"],
    customer["email"],
    client["email"],
    buyer["email"],
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.includes("@")) return c.trim().toLowerCase();
  }
  return null;
}

function extractStatus(body: Record<string, unknown>): string | null {
  const data = asRecord(body["data"]);
  const candidates: unknown[] = [
    body["status"],
    data["status"],
    body["payment_status"],
    data["payment_status"],
    body["event"],
    body["type"],
  ];
  for (const c of candidates) {
    if (typeof c === "string") return c.trim().toLowerCase();
  }
  return null;
}

/** Amount is expressed in reais by Wiapy — convert to integer cents. */
function extractAmountCents(body: Record<string, unknown>): number {
  const data = asRecord(body["data"]);
  const candidates: unknown[] = [body["amount"], data["amount"], body["value"], data["value"], body["total"], data["total"]];
  for (const c of candidates) {
    const n = typeof c === "string" ? parseFloat(c) : typeof c === "number" ? c : NaN;
    if (!isNaN(n) && n > 0) return Math.round(n * 100);
  }
  return DEFAULT_AMOUNT_CENTS;
}

function extractCoupon(body: Record<string, unknown>): string | null {
  const data = asRecord(body["data"]);
  const candidates: unknown[] = [body["coupon"], data["coupon"], body["coupon_code"], data["coupon_code"]];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return null;
}

function extractTransactionId(body: Record<string, unknown>): string | null {
  const data = asRecord(body["data"]);
  const candidates: unknown[] = [
    body["transactionId"],
    body["transaction_id"],
    data["transactionId"],
    data["transaction_id"],
    body["id"],
    data["id"],
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
    if (typeof c === "number") return String(c);
  }
  return null;
}

/**
 * Determine whether the Wiapy Pix payment was for Plano Essencial (R$ 14,90)
 * or Plano Completo VIP (R$ 29,90). Supports ?plan=query, product/offer name,
 * and amount threshold fallback.
 */
function resolvePurchasedPlan(
  queryPlan: unknown,
  body: Record<string, unknown>,
  amountCents: number,
): "essential" | "premium" {
  if (typeof queryPlan === "string") {
    const q = queryPlan.trim().toLowerCase();
    if (q === "essential" || q === "essencial") return "essential";
    if (q === "premium" || q === "completo" || q === "vip") return "premium";
  }

  const data = asRecord(body["data"]);
  const product = asRecord(body["product"] ?? data["product"]);
  const offer = asRecord(body["offer"] ?? data["offer"]);
  const textCandidates = [
    body["plan"],
    data["plan"],
    body["product_id"],
    data["product_id"],
    body["checkout_id"],
    data["checkout_id"],
    product["id"],
    offer["id"],
    body["product_name"],
    data["product_name"],
    body["offer_name"],
    data["offer_name"],
    product["name"],
    offer["name"],
  ];

  for (const candidate of textCandidates) {
    if (typeof candidate !== "string") continue;
    const lower = candidate.toLowerCase();
    if (lower.includes("9cnplfu7ltz") || lower.includes("essencial") || lower.includes("essential")) return "essential";
    if (lower.includes("6b17226d23250c167c4862b9") || lower.includes("completo") || lower.includes("vip") || lower.includes("premium")) {
      return "premium";
    }
  }

  return amountCents > 0 && amountCents <= 2200 ? "essential" : "premium";
}

// POST /api/webhooks/wiapy — no Clerk auth; verified via shared secret
router.post("/webhooks/wiapy", async (req, res) => {
  const expectedSecret = process.env["WIAPY_WEBHOOK_SECRET"];
  if (!expectedSecret) {
    req.log.error("Wiapy webhook: WIAPY_WEBHOOK_SECRET is not configured — rejecting");
    return res.status(503).json({ received: false });
  }
  const bodySecret = asRecord(req.body)["secret"];
  const provided =
    req.get("x-webhook-secret") ||
    req.get("x-wiapy-secret") ||
    (typeof req.query["secret"] === "string" ? req.query["secret"] : undefined) ||
    (typeof bodySecret === "string" ? bodySecret : undefined);
  if (provided !== expectedSecret) {
    req.log.warn("Wiapy webhook: invalid secret");
    return res.status(401).json({ received: false });
  }

  const body = asRecord(req.body);
  const status = extractStatus(body);
  const email = extractEmail(body);

  if (!status) {
    return res.json({ received: true });
  }

  // Handle subscription cancel/refund revocation
  if (REVOKED_STATUSES.includes(status)) {
    if (email) {
      const [user] = await db
        .select()
        .from(usersTable)
        .where(sql`lower(${usersTable.email}) = ${email}`)
        .limit(1);
      if (user && user.planType !== "legacy") {
        await db
          .update(usersTable)
          .set({ planType: "free", planExpiresAt: null })
          .where(eq(usersTable.id, user.id));
        req.log.info({ userId: user.id, status }, "Wiapy webhook: subscription revoked/canceled");
      }
    }
    return res.json({ received: true });
  }

  if (!PAID_STATUSES.includes(status)) {
    req.log.info({ status }, "Wiapy webhook: ignored non-paid status");
    return res.json({ received: true });
  }

  if (!email) {
    req.log.warn("Wiapy webhook: no email in payload");
    return res.json({ received: true });
  }

  const amountCents = extractAmountCents(body);
  const couponCode = extractCoupon(body);
  const purchasedPlan = resolvePurchasedPlan(req.query["plan"], body, amountCents);
  const transactionId =
    extractTransactionId(body) ??
    `sha256:${createHash("sha256").update(JSON.stringify(body)).digest("hex")}`;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(sql`lower(${usersTable.email}) = ${email}`)
    .limit(1);

  const insertedPayments = await db
    .insert(paymentsTable)
    .values({
      userId: user?.id ?? null,
      email,
      amountCents,
      couponCode,
      provider: "wiapy",
      externalId: transactionId,
      status,
      rawPayload: body,
    })
    .onConflictDoNothing({ target: [paymentsTable.provider, paymentsTable.externalId] })
    .returning({ id: paymentsTable.id });

  const isNewPayment = insertedPayments.length > 0;

  if (isNewPayment && couponCode) {
    const [coupon] = await db
      .select()
      .from(couponsTable)
      .where(sql`lower(${couponsTable.code}) = ${couponCode.toLowerCase()}`)
      .limit(1);

    await db.insert(couponRedemptionsTable).values({
      couponId: coupon?.id ?? null,
      couponCode,
      userId: user?.id ?? null,
      email,
      amountCents,
      source: "wiapy",
    });

    if (coupon) {
      await db
        .update(couponsTable)
        .set({ usageCount: sql`${couponsTable.usageCount} + 1` })
        .where(eq(couponsTable.id, coupon.id));
    }
  }

  if (!user) {
    req.log.warn({ email }, "Wiapy webhook: user not found for email (payment recorded)");
    return res.json({ received: true });
  }

  if (user.planType !== "legacy") {
    const baseMs =
      user.planExpiresAt && user.planExpiresAt.getTime() > Date.now()
        ? user.planExpiresAt.getTime()
        : Date.now();
    const nextExpiresAt = new Date(baseMs + SUBSCRIPTION_PERIOD_MS);
    const nextPlan =
      user.planType === "premium" && purchasedPlan === "essential" && baseMs > Date.now()
        ? "premium"
        : purchasedPlan;

    await db
      .update(usersTable)
      .set({ planType: nextPlan, planExpiresAt: nextExpiresAt })
      .where(eq(usersTable.id, user.id));
    req.log.info(
      { userId: user.id, nextPlan, nextExpiresAt: nextExpiresAt.toISOString() },
      "Wiapy webhook: plan activated/renewed via Pix",
    );
  }

  return res.json({ received: true });
});

export default router;
