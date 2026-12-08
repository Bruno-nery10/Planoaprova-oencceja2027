import { pgTable, serial, text, boolean, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  clerkId: text("clerk_id").notNull().unique(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  avatarUrl: text("avatar_url"),
  level: text("level"), // EF | EM | null
  points: integer("points").notNull().default(0),
  isAdmin: boolean("is_admin").notNull().default(false),
  planType: text("plan_type").notNull().default("free"), // legacy | free | essential | premium
  planExpiresAt: timestamp("plan_expires_at", { withTimezone: true }),
  blocked: boolean("blocked").notNull().default(false),
  freeQuestionsUsed: integer("free_questions_used").notNull().default(0),
  freeSimulationsUsed: integer("free_simulations_used").notNull().default(0),
  freeAiUsed: integer("free_ai_used").notNull().default(0), // legacy counter: AI conversations created (kept for history)
  freeAiInteractionsUsed: integer("free_ai_interactions_used").notNull().default(0), // trial counter: AI messages sent
  trialExtendedUntil: timestamp("trial_extended_until", { withTimezone: true }),
  lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;
