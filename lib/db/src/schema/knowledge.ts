import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  vector,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const knowledgeDocumentsTable = pgTable("knowledge_documents", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  fileName: text("file_name").notNull(),
  storageBucket: text("storage_bucket").notNull(),
  storagePath: text("storage_path").notNull(),
  contentHash: text("content_hash").notNull().unique(),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  category: text("category").notNull().default("student_guide"), // student_guide | teacher_guide | exam | exercise_list | general
  level: text("level").notNull().default("both"), // EF | EM | both
  subject: text("subject").notNull(),
  roomIds: integer("room_ids").array().notNull().default([]),
  pageCount: integer("page_count").notNull().default(0),
  chunkCount: integer("chunk_count").notNull().default(0),
  questionsExtracted: integer("questions_extracted").notNull().default(0),
  status: text("status").notNull().default("pending"), // pending | processing | completed | failed
  errorMessage: text("error_message"),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const insertKnowledgeDocumentSchema = createInsertSchema(knowledgeDocumentsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type KnowledgeDocument = typeof knowledgeDocumentsTable.$inferSelect;
export type InsertKnowledgeDocument = z.infer<typeof insertKnowledgeDocumentSchema>;

export const knowledgeChunksTable = pgTable("knowledge_chunks", {
  id: serial("id").primaryKey(),
  documentId: integer("document_id")
    .notNull()
    .references(() => knowledgeDocumentsTable.id, { onDelete: "cascade" }),
  subject: text("subject").notNull(),
  level: text("level").notNull(),
  roomIds: integer("room_ids").array().notNull().default([]),
  pageNumber: integer("page_number").notNull(),
  chunkIndex: integer("chunk_index").notNull(),
  content: text("content").notNull(),
  tokenEstimate: integer("token_estimate").notNull().default(0),
  embedding: vector("embedding", { dimensions: 1536 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type KnowledgeChunk = typeof knowledgeChunksTable.$inferSelect;
export type InsertKnowledgeChunk = typeof knowledgeChunksTable.$inferInsert;
