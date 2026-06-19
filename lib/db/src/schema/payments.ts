import { pgTable, serial, text, integer, timestamp, jsonb, uniqueIndex } from "drizzle-orm/pg-core";

export const paymentsTable = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id"),
    email: text("email"),
    amountCents: integer("amount_cents").notNull().default(0),
    couponCode: text("coupon_code"),
    provider: text("provider").notNull().default("wiapy"),
    externalId: text("external_id"),
    status: text("status").notNull(),
    rawPayload: jsonb("raw_payload"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    providerExternalIdUnique: uniqueIndex("payments_provider_external_id_unique").on(t.provider, t.externalId),
  })
);

export type Payment = typeof paymentsTable.$inferSelect;
