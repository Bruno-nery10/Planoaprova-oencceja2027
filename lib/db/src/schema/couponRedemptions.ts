import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const couponRedemptionsTable = pgTable("coupon_redemptions", {
  id: serial("id").primaryKey(),
  couponId: integer("coupon_id"),
  couponCode: text("coupon_code").notNull(),
  userId: integer("user_id"),
  email: text("email"),
  amountCents: integer("amount_cents").notNull().default(0), // revenue attributed to this redemption
  source: text("source").notNull().default("app"), // app | wiapy
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CouponRedemption = typeof couponRedemptionsTable.$inferSelect;
