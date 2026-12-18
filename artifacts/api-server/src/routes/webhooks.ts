import { Router } from "express";
import { createHash } from "node:crypto";
import { db } from "@workspace/db";
import { usersTable, paymentsTable, couponsTable, couponRedemptionsTable } from "@workspace/db";
import { and, eq, sql } from "drizzle-orm";
import { resolvePaymentAmounts } from "../utils/wiapyFees";

const router = Router();

const PAID_STATUSES = [
  "paid",
  "approved",
  "completed",
  "aprovado",
  "pago",
  "confirmed",
  "confirmado",
  "purchase.approved",
  "payment.approved",
  "payment.paid",
  "pix.paid",
  "subscription.active",
  "subscription.renewed",
];

const PENDING_STATUSES = [
  "pending",
  "waiting_payment",
  "waiting",
  "created",
  "open",
  "unpaid",
  "pix_generated",
  "pix.created",
  "pix_created",
  "payment.pending",
  "payment.created",
  "charge.created",
  "pendente",
  "aguardando",
  "aguardando_pagamento",
  "gerado",
  "em_aberto",
  "analise",
  "in_analysis",
];

const REFUND_REVOKE_STATUSES = [
  "refunded",
  "chargeback",
  "reembolsado",
  "estornado",
  "subscription.canceled",
  "subscription.expired",
];

const UNPAID_CANCEL_STATUSES = [
  "canceled",
  "cancelled",
  "cancelado",
  "expired",
  "expirado",
  "failed",
  "refused",
  "recusado",
];

// Default fallback amount (Completo VIP R$ 37,90 = 3790 cents) when payload omits amount.
const DEFAULT_AMOUNT_CENTS = 3790;
const SUBSCRIPTION_PERIOD_MS = 31 * 24 * 60 * 60 * 1000;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function parseMoneyToCents(raw: unknown, allowZero = false): number | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const n = typeof raw === "string" ? parseFloat(raw.replace(",", ".")) : typeof raw === "number" ? raw : NaN;
  if (isNaN(n)) return null;
  if (!allowZero && n <= 0) return null;
  if (allowZero && n < 0) return null;
  // Heuristic: integer >= 1000 in non-cents fields is already in cents (all plans are < R$ 1.000).
  if (Number.isInteger(n) && n >= 1000) return n;
  return Math.round(n * 100);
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
    if (typeof c === "string" && c.trim()) return c.trim().toLowerCase();
  }
  return null;
}

function extractAmountCents(body: Record<string, unknown>): number {
  const data = asRecord(body["data"]);
  const centCandidates: unknown[] = [body["amount_cents"], data["amount_cents"], body["value_cents"], data["value_cents"]];
  for (const c of centCandidates) {
    const n = typeof c === "string" ? parseInt(c, 10) : typeof c === "number" ? c : NaN;
    if (!isNaN(n) && n > 0) return Math.round(n);
  }
  const candidates: unknown[] = [body["amount"], data["amount"], body["value"], data["value"], body["total"], data["total"]];
  for (const c of candidates) {
    const parsed = parseMoneyToCents(c);
    if (parsed !== null) return parsed;
  }
  return DEFAULT_AMOUNT_CENTS;
}

function extractExplicitFeeAndNet(
  body: Record<string, unknown>,
): { explicitFeeCents: number | null; explicitNetCents: number | null } {
  const data = asRecord(body["data"]);

  let explicitFeeCents: number | null = null;
  for (const c of [body["fee_cents"], data["fee_cents"]]) {
    const n = typeof c === "string" ? parseInt(c, 10) : typeof c === "number" ? c : NaN;
    if (!isNaN(n) && n >= 0) { explicitFeeCents = Math.round(n); break; }
  }
  if (explicitFeeCents === null) {
    for (const c of [body["fee"], data["fee"], body["fee_amount"], data["fee_amount"], body["tax"], data["tax"], body["taxa"], data["taxa"]]) {
      const parsed = parseMoneyToCents(c, true);
      if (parsed !== null) { explicitFeeCents = parsed; break; }
    }
  }

  let explicitNetCents: number | null = null;
  for (const c of [body["net_amount_cents"], data["net_amount_cents"]]) {
    const n = typeof c === "string" ? parseInt(c, 10) : typeof c === "number" ? c : NaN;
    if (!isNaN(n) && n >= 0) { explicitNetCents = Math.round(n); break; }
  }
  if (explicitNetCents === null) {
    for (const c of [body["net_amount"], data["net_amount"], body["amount_net"], data["amount_net"], body["liquid_amount"], data["liquid_amount"], body["valor_liquido"], data["valor_liquido"]]) {
      const parsed = parseMoneyToCents(c, true);
      if (parsed !== null) { explicitNetCents = parsed; break; }
    }
  }

  return { explicitFeeCents, explicitNetCents };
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
    body["charge_id"],
    data["charge_id"],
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
 * Determine whether the Wiapy Pix payment was for Plano Essencial (R$ 27,90)
 * or Plano Completo VIP (R$ 37,90). Supports ?plan=query, product/offer IDs/names,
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

  return amountCents > 0 && amountCents <= 3290 ? "essential" : "premium";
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
  const rawStatus = extractStatus(body);
  const email = extractEmail(body);

  if (!rawStatus) {
    return res.json({ received: true });
  }

  const rawAmountCents = extractAmountCents(body);
  const { explicitFeeCents, explicitNetCents } = extractExplicitFeeAndNet(body);
  const { amountCents, feeCents, netAmountCents } = resolvePaymentAmounts(
    rawAmountCents,
    explicitFeeCents,
    explicitNetCents,
  );
  const couponCode = extractCoupon(body);
  const purchasedPlan = resolvePurchasedPlan(req.query["plan"], body, amountCents);
  const transactionId =
    extractTransactionId(body) ??
    `sha256:${createHash("sha256").update(JSON.stringify(body)).digest("hex")}`;

  const user = email
    ? (
        await db
          .select()
          .from(usersTable)
          .where(sql`lower(${usersTable.email}) = ${email}`)
          .limit(1)
      )[0]
    : undefined;

  const [existingPayment] = await db
    .select()
    .from(paymentsTable)
    .where(and(eq(paymentsTable.provider, "wiapy"), eq(paymentsTable.externalId, transactionId)))
    .limit(1);

  // 1) Refund / chargeback / cancellation / expired Pix
  if (REFUND_REVOKE_STATUSES.includes(rawStatus) || UNPAID_CANCEL_STATUSES.includes(rawStatus)) {
    const normalizedStatus = REFUND_REVOKE_STATUSES.includes(rawStatus) && !rawStatus.includes("cancel")
      ? "refunded"
      : "canceled";

    if (existingPayment) {
      // Do not mark a previously paid transaction canceled due to unrelated non-refund timeout.
      if (existingPayment.status !== "paid" || REFUND_REVOKE_STATUSES.includes(rawStatus)) {
        await db
          .update(paymentsTable)
          .set({ status: normalizedStatus, rawPayload: body, updatedAt: new Date() })
          .where(eq(paymentsTable.id, existingPayment.id));
      }
    } else if (email) {
      await db.insert(paymentsTable).values({
        userId: user?.id ?? null,
        email,
        planType: purchasedPlan,
        amountCents,
        feeCents,
        netAmountCents,
        couponCode,
        provider: "wiapy",
        externalId: transactionId,
        status: normalizedStatus,
        rawPayload: body,
      }).onConflictDoNothing({ target: [paymentsTable.provider, paymentsTable.externalId] });
    }

    const shouldRevokeUser =
      REFUND_REVOKE_STATUSES.includes(rawStatus) || existingPayment?.status === "paid";

    if (shouldRevokeUser && user && user.planType !== "legacy") {
      await db
        .update(usersTable)
        .set({ planType: "free", planExpiresAt: null })
        .where(eq(usersTable.id, user.id));
      req.log.info({ userId: user.id, rawStatus }, "Wiapy webhook: subscription revoked");
    }
    return res.json({ received: true, status: normalizedStatus });
  }

  // 2) Pending / Pix generated — record as "pending", NEVER grant access
  if (PENDING_STATUSES.includes(rawStatus)) {
    if (!email) {
      req.log.info({ rawStatus }, "Wiapy webhook: pending event without email");
      return res.json({ received: true, status: "pending" });
    }

    if (existingPayment) {
      // Never downgrade an already paid transaction back to pending.
      if (existingPayment.status !== "paid") {
        await db
          .update(paymentsTable)
          .set({
            userId: existingPayment.userId ?? user?.id ?? null,
            planType: purchasedPlan,
            amountCents,
            feeCents,
            netAmountCents,
            status: "pending",
            rawPayload: body,
            updatedAt: new Date(),
          })
          .where(eq(paymentsTable.id, existingPayment.id));
      }
    } else {
      await db.insert(paymentsTable).values({
        userId: user?.id ?? null,
        email,
        planType: purchasedPlan,
        amountCents,
        feeCents,
        netAmountCents,
        couponCode,
        provider: "wiapy",
        externalId: transactionId,
        status: "pending",
        rawPayload: body,
      }).onConflictDoNothing({ target: [paymentsTable.provider, paymentsTable.externalId] });
    }

    req.log.info({ email, transactionId, rawStatus }, "Wiapy webhook: Pix pending recorded (access NOT granted)");
    return res.json({ received: true, status: "pending" });
  }

  // 3) Unknown / non-paid status — ignore safely without granting access
  if (!PAID_STATUSES.includes(rawStatus)) {
    req.log.info({ rawStatus }, "Wiapy webhook: ignored unrecognized non-paid status");
    return res.json({ received: true });
  }

  if (!email) {
    req.log.warn("Wiapy webhook: paid event without email in payload");
    return res.json({ received: true });
  }

  const wasAlreadyPaid = existingPayment?.status === "paid";

  if (existingPayment) {
    await db
      .update(paymentsTable)
      .set({
        userId: existingPayment.userId ?? user?.id ?? null,
        email,
        planType: purchasedPlan,
        amountCents,
        feeCents,
        netAmountCents,
        couponCode: existingPayment.couponCode ?? couponCode,
        status: "paid",
        rawPayload: body,
        updatedAt: new Date(),
      })
      .where(eq(paymentsTable.id, existingPayment.id));
  } else {
    await db
      .insert(paymentsTable)
      .values({
        userId: user?.id ?? null,
        email,
        planType: purchasedPlan,
        amountCents,
        feeCents,
        netAmountCents,
        couponCode,
        provider: "wiapy",
        externalId: transactionId,
        status: "paid",
        rawPayload: body,
      })
      .onConflictDoNothing({ target: [paymentsTable.provider, paymentsTable.externalId] });
  }

  if (!wasAlreadyPaid && couponCode) {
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
      amountCents: netAmountCents,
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
    req.log.warn({ email }, "Wiapy webhook: user not found for email (paid payment recorded)");
    return res.json({ received: true, status: "paid" });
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
      { userId: user.id, nextPlan, netAmountCents, feeCents, nextExpiresAt: nextExpiresAt.toISOString() },
      "Wiapy webhook: payment confirmed and plan activated",
    );
  }

  return res.json({ received: true, status: "paid" });
});

export default router;
