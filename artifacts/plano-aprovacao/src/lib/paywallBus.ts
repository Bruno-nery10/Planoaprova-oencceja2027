export type PaywallReason = "trial" | "limit";

type Listener = (reason: PaywallReason) => void;

const listeners = new Set<Listener>();

export function onPaywall(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function emitPaywall(reason: PaywallReason): void {
  listeners.forEach((fn) => fn(reason));
}

export function isPlanLimitError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { status?: number; data?: { code?: string } };
  return e.status === 403 && e.data?.code === "PLAN_LIMIT";
}
