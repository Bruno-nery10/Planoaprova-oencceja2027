import { Router } from "express";
import { createHash } from "node:crypto";
import { db } from "@workspace/db";
import { usersTable, paymentsTable, couponsTable, couponRedemptionsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

const router = Router();

const PAID_STATUSES = ["paid", "approved", "completed", "aprovado", "pago", "purchase.approved"];

// Default lifetime price when the webhook omits an amount: R$ 47,00.
const DEFAULT_AMOUNT_CENTS = 4700;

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

// POST /api/webhooks/wiapy — no Clerk auth; verified via shared secret
router.post("/webhooks/wiapy", async (req, res) => {
  const expectedSecret = process.env["WIAPY_WEBHOOK_SECRET"];
  // Fail closed: without a configured secret we cannot authenticate the caller,
  // so we must never process upgrades (would allow unauthenticated premium grants).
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

  if (!status || !PAID_STATUSES.includes(status)) {
    req.log.info({ status }, "Wiapy webhook: ignored non-paid status");
    return res.json({ received: true });
  }

  if (!email) {
    req.log.warn("Wiapy webhook: no email in payload");
    return res.json({ received: true });
  }

  const amountCents = extractAmountCents(body);
  const couponCode = extractCoupon(body);
  // Idempotency key: prefer the provider transaction id; otherwise derive a stable
  // hash of the payload so identical retried deliveries collide on the unique index.
  // Postgres unique indexes do NOT dedupe NULLs, so we must never store NULL here.
  const transactionId =
    extractTransactionId(body) ??
    `sha256:${createHash("sha256").update(JSON.stringify(body)).digest("hex")}`;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(sql`lower(${usersTable.email}) = ${email}`)
    .limit(1);

  // Record the payment idempotently (unique on provider + externalId). When the
  // same transaction is delivered twice, the insert is a no-op and returns [].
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

  // Attribute coupon revenue once per new payment.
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

  if (user.planType === "free") {
    await db.update(usersTable).set({ planType: "premium" }).where(eq(usersTable.id, user.id));
    req.log.info({ userId: user.id }, "Wiapy webhook: user upgraded to premium");
  } else {
    req.log.info({ userId: user.id, planType: user.planType }, "Wiapy webhook: no upgrade needed (not a free user)");
  }

  return res.json({ received: true });
});

export default router;
