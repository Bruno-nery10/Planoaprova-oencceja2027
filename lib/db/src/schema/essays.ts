import { pgTable, serial, text, integer, real, timestamp, jsonb, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const essayThemesTable = pgTable("essay_themes", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  level: text("level").notNull(), // EF | EM | both
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertEssayThemeSchema = createInsertSchema(essayThemesTable).omit({ id: true, createdAt: true });
export type InsertEssayTheme = z.infer<typeof insertEssayThemeSchema>;
export type EssayTheme = typeof essayThemesTable.$inferSelect;

export const essaysTable = pgTable("essays", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  themeId: integer("theme_id").notNull(),
  text: text("text").notNull(),
  wordCount: integer("word_count").notNull(),
  status: text("status").notNull().default("pending"), // pending | corrected
  score: real("score"),
  correctionData: jsonb("correction_data").$type<{
    totalScore: number;
    competencies: {
      c1: { score: number; title: string; comment: string; suggestion: string };
      c2: { score: number; title: string; comment: string; suggestion: string };
      c3: { score: number; title: string; comment: string; suggestion: string };
      c4: { score: number; title: string; comment: string; suggestion: string };
      c5: { score: number; title: string; comment: string; suggestion: string };
    };
    overall: string;
    strengths: string[];
    improvements: string[];
  }>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  // At most one draft per (user, theme); submitted essays (pending/corrected) are unaffected.
  draftUserThemeUnique: uniqueIndex("essays_draft_user_theme_unique").on(t.userId, t.themeId).where(sql`status = 'draft'`),
}));

export const insertEssaySchema = createInsertSchema(essaysTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertEssay = z.infer<typeof insertEssaySchema>;
export type Essay = typeof essaysTable.$inferSelect;
