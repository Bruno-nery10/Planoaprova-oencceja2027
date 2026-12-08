import { Card, CardContent } from "@/components/ui/card";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

export async function adminFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const adminKey = localStorage.getItem("admin_key");
  const headers = new Headers(init.headers);
  if (adminKey) {
    headers.set("Authorization", `Bearer ${adminKey}`);
  }
  return fetch(`${basePath}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
}

export function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function formatDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function formatCents(cents: number | null | undefined) {
  const v = (cents ?? 0) / 100;
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export const PLAN_LABELS: Record<string, string> = {
  legacy: "Fundador",
  free: "Grátis (2d)",
  essential: "Essencial",
  premium: "Completo VIP",
};

export function PlanBadge({ plan }: { plan: string | null | undefined }) {
  const p = plan ?? "free";
  const cls =
    p === "premium"
      ? "bg-amber-100 text-amber-700 border-amber-200"
      : p === "essential"
      ? "bg-emerald-100 text-emerald-700 border-emerald-200"
      : p === "legacy"
      ? "bg-blue-100 text-blue-700 border-blue-200"
      : "bg-secondary text-muted-foreground border-border";
  return (
    <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-medium ${cls}`}>
      {PLAN_LABELS[p] ?? p}
    </span>
  );
}

export function StatCard({ label, value, icon: Icon, color, sub }: any) {
  return (
    <Card className="border-0 shadow-sm">
      <CardContent className="p-3 sm:p-4 flex items-center gap-3">
        <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
          <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-lg sm:text-2xl font-bold leading-tight truncate">{value}</p>
          <p className="text-xs text-muted-foreground leading-tight line-clamp-2">{label}</p>
          {sub && <p className="text-[10px] text-muted-foreground mt-0.5 truncate">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}
