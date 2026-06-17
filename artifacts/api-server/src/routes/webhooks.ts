import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { sql } from "drizzle-orm";

const router = Router();

const PAID_STATUSES = ["paid", "approved", "completed", "aprovado", "pago", "purchase.approved"];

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

// POST /api/webhooks/wiapy — no Clerk auth; verified via shared secret
router.post("/webhooks/wiapy", async (req, res) => {
  const expectedSecret = process.env["WIAPY_WEBHOOK_SECRET"];
  if (expectedSecret) {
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

  const [user] = await db
    .select()
    .from(usersTable)
    .where(sql`lower(${usersTable.email}) = ${email}`)
    .limit(1);

  if (!user) {
    req.log.warn({ email }, "Wiapy webhook: user not found for email");
    return res.json({ received: true });
  }

  if (user.planType === "free") {
    await db.update(usersTable).set({ planType: "premium" }).where(sql`${usersTable.id} = ${user.id}`);
    req.log.info({ userId: user.id }, "Wiapy webhook: user upgraded to premium");
  } else {
    req.log.info({ userId: user.id, planType: user.planType }, "Wiapy webhook: no upgrade needed (not a free user)");
  }

  return res.json({ received: true });
});

export default router;
