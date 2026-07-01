// ─── Trial limits for the freemium plan ──────────────────────────────────────
// Only `planType === "free"` users are subject to the trial. `legacy` (Fundadores)
// and `premium` users are never gated.
//
// The trial is a single global gate: once expired, every gated feature returns
// 403 { code: "PLAN_LIMIT" }. Expiry triggers on ANY of:
//   - now > max(createdAt + 72h, trialExtendedUntil)
//   - freeQuestionsUsed > 80
//   - freeSimulationsUsed > 8
//   - freeAiInteractionsUsed > 60

export const TRIAL_LIMITS = {
  questions: 80,
  simulations: 8,
  aiInteractions: 60,
  durationMs: 72 * 60 * 60 * 1000,
} as const;

export const PLAN_LIMIT_CODE = "PLAN_LIMIT";

export type TrialUser = {
  planType: string;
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

/** Only "free" users are subject to the trial. legacy / premium are unlimited. */
export function isLimitedPlan(user: { planType: string }): boolean {
  return user.planType === "free";
}

/** The moment the time-based trial window closes. */
export function trialExpiresAt(user: TrialUser): Date {
  const base = new Date(user.createdAt).getTime() + TRIAL_LIMITS.durationMs;
  const extended = user.trialExtendedUntil ? new Date(user.trialExtendedUntil).getTime() : 0;
  return new Date(Math.max(base, extended));
}

/** Returns which condition expired the trial, or null if still active. */
export function trialExpiryReason(user: TrialUser, now: Date = new Date()): string | null {
  if (!isLimitedPlan(user)) return null;
  if (now.getTime() > trialExpiresAt(user).getTime()) return "time";
  if (user.freeQuestionsUsed > TRIAL_LIMITS.questions) return "questions";
  if (user.freeSimulationsUsed > TRIAL_LIMITS.simulations) return "simulations";
  if (user.freeAiInteractionsUsed > TRIAL_LIMITS.aiInteractions) return "ai";
  return null;
}

/** True when a free user's trial has expired (any condition). */
export function isTrialExpired(user: TrialUser, now: Date = new Date()): boolean {
  return trialExpiryReason(user, now) !== null;
}

/** Structured trial status exposed on UserProfile for the frontend paywall. */
export function getTrialStatus(user: TrialUser, now: Date = new Date()): TrialStatus {
  const limited = isLimitedPlan(user);
  const reason = trialExpiryReason(user, now);
  return {
    limited,
    expired: reason !== null,
    expiresAt: limited ? trialExpiresAt(user).toISOString() : null,
    questionsUsed: user.freeQuestionsUsed,
    questionsLimit: TRIAL_LIMITS.questions,
    simulationsUsed: user.freeSimulationsUsed,
    simulationsLimit: TRIAL_LIMITS.simulations,
    aiInteractionsUsed: user.freeAiInteractionsUsed,
    aiInteractionsLimit: TRIAL_LIMITS.aiInteractions,
    reason,
  };
}
