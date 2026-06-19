import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

export const adminAccessLogsTable = pgTable("admin_access_logs", {
  id: serial("id").primaryKey(),
  adminUserId: integer("admin_user_id"),
  adminClerkId: text("admin_clerk_id"),
  targetUserId: integer("target_user_id"),
  action: text("action").notNull(), // e.g. view_as_student, grant_premium, block_user
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type AdminAccessLog = typeof adminAccessLogsTable.$inferSelect;
