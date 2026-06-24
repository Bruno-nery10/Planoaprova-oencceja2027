import { Router } from "express";
import { getAuth } from "@clerk/express";
import { requireApiAuth } from "../middlewares/requireApiAuth";
import { db } from "@workspace/db";
import { couponsTable, couponRedemptionsTable, usersTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { RedeemCouponBody, CreateCouponBody, UpdateCouponBody } from "@workspace/api-zod";
import { requireAdmin } from "../utils/requireAdmin";

const router = Router();

type CouponRow = typeof couponsTable.$inferSelect;

function serializeCoupon(c: CouponRow) {
  return {
    id: c.id,
    code: c.code,
    description: c.description,
    discountType: c.discountType,
    discountValue: c.discountValue,
    active: c.active,
    validUntil: c.validUntil ? c.validUntil.toISOString() : null,
    usageLimit: c.usageLimit,
    usageCount: c.usageCount,
    createdAt: c.createdAt.toISOString(),
  };
}

function discountLabel(c: CouponRow): string {
  if (c.discountType === "percent") return `${c.discountValue}% de desconto`;
  return `R$ ${(c.discountValue / 100).toFixed(2).replace(".", ",")} de desconto`;
}

/** A coupon is usable if active, not expired, and under its usage limit. */
function isCouponUsable(c: CouponRow): boolean {
  if (!c.active) return false;
  if (c.validUntil && c.validUntil.getTime() < Date.now()) return false;
  if (c.usageLimit !== null && c.usageCount >= c.usageLimit) return false;
  return true;
}

// ─── In-app coupon redemption ─────────────────────────────────────────────────
// 100%-off coupons grant premium instantly. Partial coupons are applied on the
// Wiapy checkout page, so we just tell the client to use it there.
// POST /api/coupons/redeem
router.post("/coupons/redeem", requireApiAuth, async (req, res) => {
  const parsed = RedeemCouponBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const auth = getAuth(req);
  const clerkId = auth.userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);
  if (!user) return res.status(404).json({ error: "User not found" });

  const code = parsed.data.code.trim();
  const [coupon] = await db
    .select()
    .from(couponsTable)
    .where(sql`lower(${couponsTable.code}) = ${code.toLowerCase()}`)
    .limit(1);

  if (!coupon || !isCouponUsable(coupon)) {
    return res.json({ status: "invalid", message: "Cupom inválido ou expirado." });
  }

  const isFullDiscount = coupon.discountType === "percent" && coupon.discountValue >= 100;

  if (isFullDiscount) {
    if (user.planType === "free") {
      await db.update(usersTable).set({ planType: "premium" }).where(eq(usersTable.id, user.id));
      await db.insert(couponRedemptionsTable).values({
        couponId: coupon.id,
        couponCode: coupon.code,
        userId: user.id,
        email: user.email,
        amountCents: 0,
        source: "app",
      });
      await db
        .update(couponsTable)
        .set({ usageCount: sql`${couponsTable.usageCount} + 1` })
        .where(eq(couponsTable.id, coupon.id));
    }
    return res.json({
      status: "granted",
      message: "Cupom aplicado! Você agora tem acesso premium vitalício. 🎉",
      planType: "premium",
    });
  }

  // Partial discount: redeemed at checkout on Wiapy's page.
  return res.json({
    status: "use_on_checkout",
    message: `Cupom válido! Use o código ${coupon.code} na página de pagamento para obter ${discountLabel(coupon)}.`,
    discountLabel: discountLabel(coupon),
  });
});

// ─── Admin coupon management ──────────────────────────────────────────────────

// GET /api/admin/coupons
router.get("/admin/coupons", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;

  const coupons = await db.select().from(couponsTable).orderBy(sql`${couponsTable.createdAt} desc`);

  const stats = await db
    .select({
      couponCode: couponRedemptionsTable.couponCode,
      redemptions: sql<number>`count(*)::int`,
      revenueCents: sql<number>`coalesce(sum(${couponRedemptionsTable.amountCents}), 0)::int`,
    })
    .from(couponRedemptionsTable)
    .groupBy(couponRedemptionsTable.couponCode);

  const statsByCode = new Map(stats.map((s) => [s.couponCode.toLowerCase(), s]));

  const result = coupons.map((c) => {
    const s = statsByCode.get(c.code.toLowerCase());
    return {
      ...serializeCoupon(c),
      redemptions: s ? Number(s.redemptions) : 0,
      revenueCents: s ? Number(s.revenueCents) : 0,
    };
  });

  return res.json({ coupons: result });
});

// POST /api/admin/coupons
router.post("/admin/coupons", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;

  const parsed = CreateCouponBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });
  const data = parsed.data;

  const [created] = await db
    .insert(couponsTable)
    .values({
      code: data.code.trim(),
      description: data.description ?? null,
      discountType: data.discountType,
      discountValue: data.discountValue,
      active: data.active ?? true,
      validUntil: data.validUntil ? new Date(data.validUntil) : null,
      usageLimit: data.usageLimit ?? null,
    })
    .returning();

  return res.status(201).json(serializeCoupon(created!));
});

// PUT /api/admin/coupons/:id
router.put("/admin/coupons/:id", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;

  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const parsed = UpdateCouponBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });
  const data = parsed.data;

  const [updated] = await db
    .update(couponsTable)
    .set({
      code: data.code.trim(),
      description: data.description ?? null,
      discountType: data.discountType,
      discountValue: data.discountValue,
      active: data.active ?? true,
      validUntil: data.validUntil ? new Date(data.validUntil) : null,
      usageLimit: data.usageLimit ?? null,
    })
    .where(eq(couponsTable.id, id))
    .returning();

  if (!updated) return res.status(404).json({ error: "Coupon not found" });
  return res.json(serializeCoupon(updated));
});

// DELETE /api/admin/coupons/:id
router.delete("/admin/coupons/:id", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;

  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  await db.delete(couponsTable).where(eq(couponsTable.id, id));
  return res.json({ success: true });
});

export default router;
