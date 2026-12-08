import { Router } from "express";
import { getAuth } from "@clerk/express";
import { requireApiAuth } from "../middlewares/requireApiAuth";
import { db } from "@workspace/db";
import { aiProfessorsTable, roomsTable, questionsTable, studyContentTable, userAnswersTable, usersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { ensureDefaultProfessors, getProfessorForRoom } from "../services/professorService";

function formatProfessorShortName(name?: string | null): string | null {
  if (!name) return null;
  return name.split("—")[0].trim() || name;
}

const router = Router();

// GET /api/rooms
router.get("/rooms", requireApiAuth, async (req, res) => {
  const level = req.query.level as string | undefined;

  const query = level
    ? db.select().from(roomsTable).where(eq(roomsTable.level, level)).orderBy(roomsTable.sortOrder)
    : db.select().from(roomsTable).orderBy(roomsTable.sortOrder);

  const rooms = await query;
  await ensureDefaultProfessors();
  const professors = await db.select().from(aiProfessorsTable);
  const profByRoom = new Map(professors.map((p) => [p.roomId, formatProfessorShortName(p.name)]));

  // Get current user to compute progress
  const clerkId = getAuth(req).userId!;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.clerkId, clerkId)).limit(1);

  const result = await Promise.all(rooms.map(async (room) => {
    let progress = null;
    if (user) {
      const answers = await db.select().from(userAnswersTable).where(
        and(
          eq(userAnswersTable.userId, user.id),
        )
      );
      const roomQuestions = await db
        .select()
        .from(questionsTable)
        .where(and(eq(questionsTable.roomId, room.id), eq(questionsTable.reviewStatus, "confirmed")));
      if (roomQuestions.length > 0) {
        const roomQuestionIds = new Set(roomQuestions.map(q => q.id));
        const roomAnswers = answers.filter(a => roomQuestionIds.has(a.questionId));
        const correct = roomAnswers.filter(a => a.correct).length;
        progress = roomAnswers.length > 0 ? (correct / roomAnswers.length) * 100 : 0;
      }
    }

    return {
      id: room.id,
      name: room.name,
      subject: room.subject,
      level: room.level,
      description: room.description,
      color: room.color,
      icon: room.icon,
      topicCount: room.topics.length,
      progress,
      professorName: profByRoom.get(room.id) ?? null,
    };
  }));

  return res.json(result);
});

// GET /api/rooms/:id
router.get("/rooms/:id", requireApiAuth, async (req, res) => {
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.id, id)).limit(1);
  if (!room) return res.status(404).json({ error: "Room not found" });

  const professor = await getProfessorForRoom(room);

  return res.json({
    id: room.id,
    name: room.name,
    subject: room.subject,
    level: room.level,
    description: room.description,
    color: room.color,
    icon: room.icon,
    topics: room.topics,
    topicCount: room.topics.length,
    progress: null,
    professorName: formatProfessorShortName(professor?.name),
  });
});

// GET /api/rooms/:id/content
router.get("/rooms/:id/content", requireApiAuth, async (req, res) => {
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const content = await db.select().from(studyContentTable).where(eq(studyContentTable.roomId, id));
  return res.json(content);
});

// GET /api/rooms/:id/questions
router.get("/rooms/:id/questions", requireApiAuth, async (req, res) => {
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const topic = (req.query["topic"] as string | undefined)?.trim();
  const difficulty = (req.query["difficulty"] as string | undefined)?.trim();
  const group = (req.query["group"] as string | undefined)?.trim();

  const conditions = [
    eq(questionsTable.roomId, id),
    eq(questionsTable.reviewStatus, "confirmed"),
  ];
  if (topic) conditions.push(eq(questionsTable.topic, topic));
  if (difficulty) conditions.push(eq(questionsTable.difficulty, difficulty));
  if (group) conditions.push(eq(questionsTable.contentGroup, group));

  const questions = await db.select().from(questionsTable).where(and(...conditions));
  return res.json(
    questions.map(q => ({
      id: q.id,
      roomId: q.roomId,
      topic: q.topic,
      contentGroup: q.contentGroup,
      difficulty: q.difficulty,
      statement: q.statement,
      alternatives: q.alternatives,
      explanation: null, // not revealed until answered
    }))
  );
});

export default router;
