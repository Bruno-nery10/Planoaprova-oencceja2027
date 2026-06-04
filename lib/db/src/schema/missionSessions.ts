import { pgTable, serial, integer, timestamp, boolean, numeric, varchar, date } from "drizzle-orm/pg-core";
import { roomsTable } from "./rooms";

export const missionSessionsTable = pgTable("mission_sessions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id", { length: 255 }).notNull(),
  roomId: integer("room_id").notNull().references(() => roomsTable.id),
  subjectName: varchar("subject_name", { length: 100 }).notNull(),
  date: date("date", { mode: "string" }).notNull(),
  totalAnswered: integer("total_answered").notNull().default(0),
  correctCount: integer("correct_count").notNull().default(0),
  score: integer("score").notNull().default(0),
  grade: numeric("grade", { precision: 4, scale: 1 }).notNull().default("0"),
  passed: boolean("passed").notNull().default(false),
  completedAt: timestamp("completed_at", { withTimezone: true }).defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export type MissionSession = typeof missionSessionsTable.$inferSelect;
export type InsertMissionSession = typeof missionSessionsTable.$inferInsert;
