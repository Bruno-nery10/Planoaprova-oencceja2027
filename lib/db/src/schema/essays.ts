import { pgTable, serial, text, integer, real, timestamp, jsonb } from "drizzle-orm/pg-core";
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
    score: number;
    spelling: number;
    grammar: number;
    argumentation: number;
    errors: string[];
    positives: string[];
    improved: string;
  }>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertEssaySchema = createInsertSchema(essaysTable).omit({ id: true, createdAt: true });
export type InsertEssay = z.infer<typeof insertEssaySchema>;
export type Essay = typeof essaysTable.$inferSelect;
