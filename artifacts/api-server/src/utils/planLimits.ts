export const FREE_LIMITS = {
  questions: 10,
  simulations: 1,
  ai: 1,
} as const;

export const PLAN_LIMIT_CODE = "PLAN_LIMIT";

type PlanUser = {
  planType: string;
  freeQuestionsUsed: number;
  freeSimulationsUsed: number;
  freeAiUsed: number;
};

export function isFreeQuestionsExhausted(user: PlanUser): boolean {
  return user.planType === "free" && user.freeQuestionsUsed >= FREE_LIMITS.questions;
}

export function isFreeSimulationsExhausted(user: PlanUser): boolean {
  return user.planType === "free" && user.freeSimulationsUsed >= FREE_LIMITS.simulations;
}

export function isFreeAiExhausted(user: PlanUser): boolean {
  return user.planType === "free" && user.freeAiUsed >= FREE_LIMITS.ai;
}
