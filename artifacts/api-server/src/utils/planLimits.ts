import { and, eq, gte, ne, sql } from "drizzle-orm";
import { db, conversations, essaysTable, messages } from "@workspace/db";

// ─── Trial & Plan Limits ──────────────────────────────────────────────────────
// Plans:
//   - "free": 5-day (120h) trial with tasting limits; gated with PLAN_LIMIT after expiry
//   - "essential" (R$ 27,90/mês): unlimited rooms, questions, simulations; 30 AI msgs/month, 2 essays/month, no audio
//   - "premium" (R$ 37,90/mês): unlimited everything (AI professors, audio TTS, essays, simulations)
//   - "legacy": grandfathered lifetime unlimited

export const TRIAL_LIMITS = {
  questions: 50,
  simulations: 5,
  aiInteractions: 20,
  essays: 1,
  durationMs: 5 * 24 * 60 * 60 * 1000, // 5 dias
} as const;

export const ESSENTIAL_MONTHLY_LIMITS = {
  aiInteractionsPerMonth: 30,
  essaysPerMonth: 2,
  allowAudio: false,
} as const;

export const PLAN_LIMIT_CODE = "PLAN_LIMIT";

export type TrialUser = {
  planType: string;
  planExpiresAt?: Date | null;
  freeQuestionsUsed: number;
  freeSimulationsUsed: number;
  freeAiInteractionsUsed: number;
  trialExtendedUntil: Date | null;
  createdAt: Date;
};

export type TrialStatus = {
  limited: boolean;
  expired: boolean;
  expiresAt: string | null;
  questionsUsed: number;
  questionsLimit: number;
  simulationsUsed: number;
  simulationsLimit: number;
  aiInteractionsUsed: number;
  aiInteractionsLimit: number;
  reason: string | null;
};

/** Only "free" users are subject to the 2-day trial. */
export function isLimitedPlan(user: { planType: string }): boolean {
  return user.planType === "free";
}

export function isPaidPlan(user: { planType: string }): boolean {
  return user.planType === "essential" || user.planType === "premium";
}

export function hasAudioAccess(planType: string): boolean {
  return planType === "premium" || planType === "legacy";
}

/** The moment the 5-day free trial window closes. */
export function trialExpiresAt(user: TrialUser): Date {
  const base = new Date(user.createdAt).getTime() + TRIAL_LIMITS.durationMs;
  const extended = user.trialExtendedUntil ? new Date(user.trialExtendedUntil).getTime() : 0;
  return new Date(Math.max(base, extended));
}

/** Returns which condition expired access (2-day trial OR expired monthly subscription), or null if active. */
export function trialExpiryReason(user: TrialUser, now: Date = new Date()): string | null {
  if (user.planType === "legacy") return null;

  if (isPaidPlan(user)) {
    if (user.planExpiresAt && now.getTime() > new Date(user.planExpiresAt).getTime()) {
      return "subscription_expired";
    }
    return null;
  }

  if (!isLimitedPlan(user)) return null;
  if (now.getTime() > trialExpiresAt(user).getTime()) return "time";
  if (user.freeQuestionsUsed > TRIAL_LIMITS.questions) return "questions";
  if (user.freeSimulationsUsed > TRIAL_LIMITS.simulations) return "simulations";
  if (user.freeAiInteractionsUsed > TRIAL_LIMITS.aiInteractions) return "ai";
  return null;
}

/** True when a free trial OR paid subscription period has expired. */
export function isTrialExpired(user: TrialUser, now: Date = new Date()): boolean {
  return trialExpiryReason(user, now) !== null;
}

/** Structured trial/subscription status exposed on UserProfile for the frontend paywall. */
export function getTrialStatus(user: TrialUser, now: Date = new Date()): TrialStatus {
  const limited = isLimitedPlan(user);
  const reason = trialExpiryReason(user, now);
  const expired = reason !== null;

  const expiresAt = limited
    ? trialExpiresAt(user).toISOString()
    : user.planExpiresAt
    ? new Date(user.planExpiresAt).toISOString()
    : null;

  return {
    limited: limited || expired,
    expired,
    expiresAt,
    questionsUsed: user.freeQuestionsUsed,
    questionsLimit: TRIAL_LIMITS.questions,
    simulationsUsed: user.freeSimulationsUsed,
    simulationsLimit: TRIAL_LIMITS.simulations,
    aiInteractionsUsed: user.freeAiInteractionsUsed,
    aiInteractionsLimit: TRIAL_LIMITS.aiInteractions,
    reason,
  };
}

function startOfCurrentMonth(): Date {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

/** Count user AI messages sent during the current month (used by Plano Essencial). */
export async function getMonthlyAiUsageCount(userId: number): Promise<number> {
  const monthStart = startOfCurrentMonth();
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(
      and(
        eq(conversations.userId, String(userId)),
        eq(messages.role, "user"),
        gte(messages.createdAt, monthStart),
      ),
    );
  return Number(row?.count ?? 0);
}

/** Count non-draft essays submitted/corrected (total for free, monthly for essential). */
export async function getEssayUsageCount(
  userId: number,
  scope: "total" | "month",
): Promise<number> {
  const conditions = [
    eq(essaysTable.userId, userId),
    ne(essaysTable.status, "draft"),
  ];
  if (scope === "month") {
    conditions.push(gte(essaysTable.createdAt, startOfCurrentMonth()));
  }
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(essaysTable)
    .where(and(...conditions));
  return Number(row?.count ?? 0);
}
