// Pure, dependency-free simulation question selection.
// Extracted from the route handler so the subject-isolation invariant
// (a single-subject simulado must contain ONLY that subject's questions)
// can be unit-tested hermetically with fixtures.

export interface RoomLike {
  id: number;
  name: string;
}

export interface QuestionLike {
  id: number;
  roomId: number;
}

export function shuffleArray<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * Resolve which rooms a simulation should draw from.
 * - When `roomIds` selects exactly one valid room, the simulation is single-subject
 *   and `subject` is that room's display name (e.g. "Língua Portuguesa").
 * - Otherwise it spans every room of the level (mixed ENCCEJA exam) and `subject` is null.
 */
export function resolveTargetRooms(
  levelRooms: RoomLike[],
  roomIds?: number[] | null,
): { targetRoomIds: number[]; subject: string | null } {
  const requested = (roomIds ?? []).filter((id) => levelRooms.some((r) => r.id === id));
  const targetRoomIds = requested.length > 0 ? requested : levelRooms.map((r) => r.id);
  let subject: string | null = null;
  if (requested.length === 1) {
    subject = levelRooms.find((r) => r.id === requested[0])?.name ?? null;
  }
  return { targetRoomIds, subject };
}

function buildInterleavedSelection<Q extends QuestionLike>(
  questionsByRoom: Map<number, Q[]>,
  answeredIds: Set<number>,
  recentSimIds: Set<number>,
  target: number,
  rng: () => number,
): Q[] {
  const roomQueues: Q[][] = [];
  for (const [, qs] of questionsByRoom) {
    const never = shuffleArray(qs.filter((q) => !answeredIds.has(q.id)), rng);
    const old = shuffleArray(qs.filter((q) => answeredIds.has(q.id) && !recentSimIds.has(q.id)), rng);
    const recent = shuffleArray(qs.filter((q) => recentSimIds.has(q.id)), rng);
    const pool = [...never, ...old, ...recent];
    if (pool.length > 0) roomQueues.push(pool);
  }

  if (roomQueues.length === 0) return [];
  shuffleArray(roomQueues, rng);

  const selected: Q[] = [];
  const indices = new Array(roomQueues.length).fill(0);

  outer: while (selected.length < target) {
    let anyAdded = false;
    for (let r = 0; r < roomQueues.length; r++) {
      if (selected.length >= target) break outer;
      const idx = indices[r]!;
      if (idx < roomQueues[r]!.length) {
        selected.push(roomQueues[r]![idx]!);
        indices[r]!++;
        anyAdded = true;
      }
    }
    if (!anyAdded) break;
  }

  return selected;
}

/**
 * Select up to `count` questions, interleaved across the target rooms, preferring
 * never-answered questions, then old ones, then recently-seen ones. Questions
 * outside `targetRoomIds` are filtered out defensively so the function alone
 * guarantees subject isolation, independent of how `questions` was fetched.
 */
export function selectSimulationQuestions<Q extends QuestionLike>(params: {
  questions: Q[];
  targetRoomIds: number[];
  count: number;
  answeredIds?: Set<number>;
  recentSimIds?: Set<number>;
  rng?: () => number;
}): Q[] {
  const { questions, targetRoomIds, count } = params;
  const answeredIds = params.answeredIds ?? new Set<number>();
  const recentSimIds = params.recentSimIds ?? new Set<number>();
  const rng = params.rng ?? Math.random;

  const target = Math.max(1, count);
  const allowed = new Set(targetRoomIds);
  const scoped = questions.filter((q) => allowed.has(q.roomId));
  if (scoped.length === 0) return [];

  const questionsByRoom = new Map<number, Q[]>();
  for (const q of scoped) {
    const existing = questionsByRoom.get(q.roomId) ?? [];
    existing.push(q);
    questionsByRoom.set(q.roomId, existing);
  }

  const selected = buildInterleavedSelection(questionsByRoom, answeredIds, recentSimIds, target, rng);

  if (selected.length < target) {
    const selectedIds = new Set(selected.map((q) => q.id));
    const remaining = shuffleArray(scoped.filter((q) => !selectedIds.has(q.id)), rng);
    selected.push(...remaining.slice(0, target - selected.length));
  }

  return selected;
}
