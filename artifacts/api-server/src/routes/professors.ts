import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { db, aiProfessorsTable, knowledgeDocumentsTable, roomsTable } from "@workspace/db";
import { requireAdmin } from "../utils/requireAdmin";
import {
  ensureDefaultProfessors,
  testProfessorWithKnowledge,
} from "../services/professorService";

const router: IRouter = Router();

// GET /api/admin/professors — list all specialized professors with room & doc stats
router.get("/admin/professors", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  await ensureDefaultProfessors();

  const professors = await db.select().from(aiProfessorsTable);
  const rooms = await db.select().from(roomsTable).orderBy(roomsTable.sortOrder, roomsTable.id);
  const docs = await db
    .select({
      id: knowledgeDocumentsTable.id,
      roomIds: knowledgeDocumentsTable.roomIds,
      status: knowledgeDocumentsTable.status,
      chunkCount: knowledgeDocumentsTable.chunkCount,
    })
    .from(knowledgeDocumentsTable);

  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const enriched = professors
    .map((prof) => {
      const room = roomMap.get(prof.roomId);
      const roomDocs = docs.filter(
        (d) => d.status === "completed" && Array.isArray(d.roomIds) && d.roomIds.includes(prof.roomId),
      );
      const indexedChunks = roomDocs.reduce((sum, d) => sum + (d.chunkCount ?? 0), 0);

      return {
        ...prof,
        roomName: room?.name ?? prof.subject,
        roomIcon: room?.icon ?? "📚",
        sortOrder: room?.sortOrder ?? 99,
        indexedDocuments: roomDocs.length,
        indexedChunks,
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  return res.json({ professors: enriched, rooms });
});

// POST /api/admin/professors — create or upsert a professor for a room
router.post("/admin/professors", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const body = req.body as {
    roomId?: number;
    code?: string;
    name?: string;
    subject?: string;
    level?: string;
    persona?: string;
    methodology?: string;
    systemInstructions?: string;
    curriculumTopics?: string[];
    temperature?: number;
    active?: boolean;
  };

  if (!body.roomId || !body.name?.trim() || !body.persona?.trim() || !body.methodology?.trim() || !body.systemInstructions?.trim()) {
    return res.status(400).json({ error: "Preencha sala, nome, persona, metodologia e instruções." });
  }

  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.id, Number(body.roomId))).limit(1);
  if (!room) return res.status(404).json({ error: "Sala não encontrada." });

  const code =
    body.code?.trim() ||
    `prof-${room.subject.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")}-${room.level.toLowerCase()}`;

  const [existing] = await db
    .select()
    .from(aiProfessorsTable)
    .where(eq(aiProfessorsTable.roomId, room.id))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(aiProfessorsTable)
      .set({
        code,
        name: body.name.trim(),
        subject: body.subject?.trim() || room.subject,
        level: body.level === "EF" || body.level === "EM" ? body.level : room.level,
        persona: body.persona.trim(),
        methodology: body.methodology.trim(),
        systemInstructions: body.systemInstructions.trim(),
        curriculumTopics: Array.isArray(body.curriculumTopics) ? body.curriculumTopics : existing.curriculumTopics,
        temperature: typeof body.temperature === "number" ? body.temperature : existing.temperature,
        active: typeof body.active === "boolean" ? body.active : existing.active,
      })
      .where(eq(aiProfessorsTable.id, existing.id))
      .returning();
    return res.json(updated);
  }

  const [created] = await db
    .insert(aiProfessorsTable)
    .values({
      roomId: room.id,
      code,
      name: body.name.trim(),
      subject: body.subject?.trim() || room.subject,
      level: body.level === "EF" || body.level === "EM" ? body.level : room.level,
      persona: body.persona.trim(),
      methodology: body.methodology.trim(),
      systemInstructions: body.systemInstructions.trim(),
      curriculumTopics: Array.isArray(body.curriculumTopics) ? body.curriculumTopics : room.topics,
      temperature: typeof body.temperature === "number" ? body.temperature : 0.35,
      active: typeof body.active === "boolean" ? body.active : true,
    })
    .returning();

  return res.status(201).json(created);
});

// PATCH /api/admin/professors/:id — edit professor behavior, methodology & prompt
router.patch("/admin/professors/:id", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "ID inválido" });

  const [existing] = await db.select().from(aiProfessorsTable).where(eq(aiProfessorsTable.id, id)).limit(1);
  if (!existing) return res.status(404).json({ error: "Professor não encontrado" });

  const body = req.body as Partial<{
    name: string;
    persona: string;
    methodology: string;
    systemInstructions: string;
    curriculumTopics: string[];
    temperature: number;
    active: boolean;
  }>;

  const [updated] = await db
    .update(aiProfessorsTable)
    .set({
      ...(body.name !== undefined ? { name: body.name.trim() } : {}),
      ...(body.persona !== undefined ? { persona: body.persona.trim() } : {}),
      ...(body.methodology !== undefined ? { methodology: body.methodology.trim() } : {}),
      ...(body.systemInstructions !== undefined ? { systemInstructions: body.systemInstructions.trim() } : {}),
      ...(Array.isArray(body.curriculumTopics) ? { curriculumTopics: body.curriculumTopics } : {}),
      ...(typeof body.temperature === "number" ? { temperature: Math.max(0, Math.min(1, body.temperature)) } : {}),
      ...(typeof body.active === "boolean" ? { active: body.active } : {}),
      updatedAt: new Date(),
    })
    .where(eq(aiProfessorsTable.id, id))
    .returning();

  void sql;
  return res.json(updated);
});

// POST /api/admin/professors/:id/test — test a professor response + inspect retrieved PDF chunks
router.post("/admin/professors/:id/test", async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = parseInt(req.params["id"] as string);
  if (isNaN(id)) return res.status(400).json({ error: "ID inválido" });

  const { message } = req.body as { message?: string };
  if (!message?.trim()) {
    return res.status(400).json({ error: "Digite uma pergunta para testar o professor." });
  }

  const [professor] = await db.select().from(aiProfessorsTable).where(eq(aiProfessorsTable.id, id)).limit(1);
  if (!professor) return res.status(404).json({ error: "Professor não encontrado" });

  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.id, professor.roomId)).limit(1);
  if (!room) return res.status(404).json({ error: "Sala do professor não encontrada" });

  const result = await testProfessorWithKnowledge({
    professor,
    room: { id: room.id, name: room.name, description: room.description, level: room.level },
    message: message.trim(),
  });

  return res.json({
    professor: { id: professor.id, name: professor.name, subject: professor.subject, level: professor.level },
    reply: result.reply,
    sources: result.sources,
  });
});

export default router;
