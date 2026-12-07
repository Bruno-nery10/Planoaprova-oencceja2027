import {
  pgTable,
  serial,
  integer,
  text,
  boolean,
  real,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { roomsTable } from "./rooms";

export const aiProfessorsTable = pgTable("ai_professors", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .unique()
    .references(() => roomsTable.id, { onDelete: "cascade" }),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  level: text("level").notNull(), // EF | EM
  persona: text("persona").notNull(),
  methodology: text("methodology").notNull(),
  systemInstructions: text("system_instructions").notNull(),
  curriculumTopics: text("curriculum_topics").array().notNull().default([]),
  temperature: real("temperature").notNull().default(0.35),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertAiProfessorSchema = createInsertSchema(aiProfessorsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type AiProfessor = typeof aiProfessorsTable.$inferSelect;
export type InsertAiProfessor = z.infer<typeof insertAiProfessorSchema>;
