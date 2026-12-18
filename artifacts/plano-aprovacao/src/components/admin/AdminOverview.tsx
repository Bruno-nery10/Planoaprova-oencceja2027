import {
  Users, Crown, Ban, UserPlus, DollarSign, TrendingUp, Ticket, Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetAdminDashboard, type AdminDashboard } from "@workspace/api-client-react";
import { StatCard, formatCents } from "./shared";

export function AdminOverview() {
  const { data, isLoading } = useGetAdminDashboard();
  const d = data as AdminDashboard | undefined;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[0,1,2,3,4,5].map(i => <Skeleton key={i} className="h-16 rounded-2xl" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <DollarSign className="w-4 h-4" /> Receita Líquida (após taxa Wiapy)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="Receita líquida total"
            value={formatCents(d?.revenueTotalCents)}
            icon={DollarSign}
            color="bg-green-100 text-green-600"
            sub={`Bruto pago: ${formatCents(d?.grossRevenueTotalCents)}`}
          />
          <StatCard label="Líquido no mês" value={formatCents(d?.revenueMonthCents)} icon={TrendingUp} color="bg-emerald-100 text-emerald-600" />
          <StatCard label="Líquido hoje" value={formatCents(d?.revenueTodayCents)} icon={Sparkles} color="bg-teal-100 text-teal-600" />
          <StatCard
            label="Pix pendentes"
            value={d?.pendingPaymentsCount ?? 0}
            icon={DollarSign}
            color="bg-amber-100 text-amber-700"
            sub={`Aguardando: ${formatCents(d?.pendingRevenueCents)}`}
          />
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <Users className="w-4 h-4" /> Usuários
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <StatCard label="Total" value={d?.totalUsers ?? 0} icon={Users} color="bg-primary/10 text-primary" sub={`Fundadores: ${d?.legacyUsers ?? 0}`} />
          <StatCard label="Completo VIP" value={d?.premiumUsers ?? 0} icon={Crown} color="bg-amber-100 text-amber-600" />
          <StatCard label="Essencial" value={d?.essentialUsers ?? 0} icon={Crown} color="bg-emerald-100 text-emerald-600" />
          <StatCard label="Grátis (5d)" value={d?.freeUsers ?? 0} icon={Users} color="bg-secondary text-muted-foreground" />
          <StatCard label="Conversão" value={`${d?.conversionRate ?? 0}%`} icon={TrendingUp} color="bg-blue-100 text-blue-600" sub="Pagos / (Grátis + Pagos)" />
          <StatCard label="Bloqueados" value={d?.blockedUsers ?? 0} icon={Ban} color="bg-rose-100 text-rose-600" />
          <StatCard label="Novos (7 dias)" value={d?.newThisWeek ?? 0} icon={UserPlus} color="bg-violet-100 text-violet-600" sub={`Hoje: ${d?.newToday ?? 0}`} />
        </div>
      </div>

      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Ticket className="w-4 h-4" /> Cupons mais usados
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {d && d.topCoupons.length > 0 ? (
            <table className="w-full text-sm">
              <thead className="border-b bg-secondary/30">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Código</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Usos</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground">Receita</th>
                </tr>
              </thead>
              <tbody>
                {d.topCoupons.map(c => (
                  <tr key={c.code} className="border-b">
                    <td className="px-4 py-3 font-mono font-medium">{c.code}</td>
                    <td className="px-4 py-3 font-mono">{c.uses}</td>
                    <td className="px-4 py-3 font-mono">{formatCents(c.revenueCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-8 text-center text-muted-foreground">Nenhum cupom resgatado ainda.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
