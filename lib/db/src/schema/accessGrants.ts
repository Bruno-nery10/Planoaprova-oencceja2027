import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

// Manual "add user by email": pre-authorize a plan for an email. Consumed on the
// person's next /users/me call (matched by normalized email), upgrading them.
export const accessGrantsTable = pgTable("access_grants", {
  id: serial("id").primaryKey(),
  email: text("email").notNull(),
  planType: text("plan_type").notNull().default("premium"),
  note: text("note"),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  consumedByUserId: integer("consumed_by_user_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AccessGrant = typeof accessGrantsTable.$inferSelect;
