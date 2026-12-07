import { pgTable, serial, text, integer, jsonb, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { knowledgeDocumentsTable } from "./knowledge";

export const studyContentTable = pgTable("study_content", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id").notNull(),
  topic: text("topic").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertStudyContentSchema = createInsertSchema(studyContentTable).omit({ id: true, createdAt: true });
export type InsertStudyContent = z.infer<typeof insertStudyContentSchema>;
export type StudyContent = typeof studyContentTable.$inferSelect;

export const questionsTable = pgTable("questions", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id").notNull(),
  subject: text("subject"),
  topic: text("topic").notNull(),
  contentGroup: text("content_group").notNull().default("Geral"),
  difficulty: text("difficulty").notNull().default("medium"), // easy | medium | hard
  statement: text("statement").notNull(),
  alternatives: jsonb("alternatives").notNull().$type<Array<{ key: string; text: string }>>(),
  correctKey: text("correct_key").notNull().default(""),
  explanation: text("explanation").notNull().default(""),
  reviewStatus: text("review_status").notNull().default("confirmed"), // confirmed | pending_review | rejected
  sourceDocumentId: integer("source_document_id").references(() => knowledgeDocumentsTable.id, {
    onDelete: "set null",
  }),
  sourceName: text("source_name"),
  sourcePage: integer("source_page"),
  contentHash: text("content_hash").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertQuestionSchema = createInsertSchema(questionsTable).omit({ id: true, createdAt: true });
export type InsertQuestion = z.infer<typeof insertQuestionSchema>;
export type Question = typeof questionsTable.$inferSelect;

export const userAnswersTable = pgTable("user_answers", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  questionId: integer("question_id").notNull(),
  selectedKey: text("selected_key").notNull(),
  correct: boolean("correct").notNull(),
  pointsEarned: integer("points_earned").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertUserAnswerSchema = createInsertSchema(userAnswersTable).omit({ id: true, createdAt: true });
export type InsertUserAnswer = z.infer<typeof insertUserAnswerSchema>;
export type UserAnswer = typeof userAnswersTable.$inferSelect;
