import { pgTable, serial, text, integer, real, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const simulationsTable = pgTable("simulations", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  level: text("level").notNull(), // EF | EM
  subject: text("subject"), // null = all subjects (mixed); room name for single-subject simulados
  status: text("status").notNull().default("pending"), // pending | completed
  score: real("score"),
  correctCount: integer("correct_count"),
  totalQuestions: integer("total_questions").notNull(),
  questionIds: jsonb("question_ids").notNull().$type<number[]>(),
  answers: jsonb("answers").$type<Array<{ questionId: number; selectedKey: string; correct: boolean }>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const insertSimulationSchema = createInsertSchema(simulationsTable).omit({ id: true, createdAt: true });
export type InsertSimulation = z.infer<typeof insertSimulationSchema>;
export type Simulation = typeof simulationsTable.$inferSelect;
