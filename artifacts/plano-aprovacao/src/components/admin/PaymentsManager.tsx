import { useState } from "react";
import { DollarSign, Clock, CheckCircle2, XCircle, Percent } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useListAdminPayments,
  type ListAdminPaymentsStatus,
  type AdminPaymentItem,
} from "@workspace/api-client-react";
import { PlanBadge, StatCard, formatCents, formatDate } from "./shared";

const FILTERS: { key: ListAdminPaymentsStatus; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "paid", label: "Pagos" },
  { key: "pending", label: "Pendentes" },
  { key: "canceled", label: "Cancelados / Estornados" },
];

function PaymentStatusBadge({ status }: { status: string }) {
  if (status === "paid") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
        <CheckCircle2 className="w-3 h-3" /> Pago
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
        <Clock className="w-3 h-3" /> Pendente
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
      <XCircle className="w-3 h-3" /> Cancelado
    </span>
  );
}

export function PaymentsManager() {
  const [statusFilter, setStatusFilter] = useState<ListAdminPaymentsStatus>("all");
  const { data, isLoading } = useListAdminPayments({ status: statusFilter });

  const payments = (data?.payments ?? []) as AdminPaymentItem[];
  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Líquido recebido (Wiapy descontada)"
          value={formatCents(summary?.netTotalCents)}
          icon={DollarSign}
          color="bg-emerald-100 text-emerald-600"
          sub={`${summary?.paidCount ?? 0} pagamento(s) confirmado(s)`}
        />
        <StatCard
          label="Total bruto (Pagos)"
          value={formatCents(summary?.grossTotalCents)}
          icon={CheckCircle2}
          color="bg-blue-100 text-blue-600"
        />
        <StatCard
          label="Taxas Wiapy descontadas"
          value={formatCents(summary?.feesTotalCents)}
          icon={Percent}
          color="bg-violet-100 text-violet-600"
        />
        <StatCard
          label="Pix pendentes (não liberados)"
          value={summary?.pendingCount ?? 0}
          icon={Clock}
          color="bg-amber-100 text-amber-700"
          sub={`Previsto líq.: ${formatCents(summary?.pendingAmountCents)}`}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setStatusFilter(f.key)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              statusFilter === f.key
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:bg-secondary/70"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center justify-between">
            <span>Histórico de Pagamentos Pix (Wiapy)</span>
            <span className="text-xs font-normal text-muted-foreground">
              {payments.length} registro{payments.length !== 1 ? "s" : ""}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : payments.length === 0 ? (
            <p className="p-8 text-center text-muted-foreground text-sm">
              Nenhum pagamento registrado neste filtro ainda.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b bg-secondary/30">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Data</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Aluno / E-mail</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Plano</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Bruto</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Taxa Wiapy</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Líquido</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b hover:bg-secondary/20 transition-colors">
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDate(p.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-sm leading-tight">{p.userName || "Lead / Sem conta"}</p>
                      <p className="text-xs text-muted-foreground">{p.email || "—"}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <PlanBadge plan={p.planType} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-muted-foreground">
                      {formatCents(p.amountCents)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-rose-600">
                      -{formatCents(p.feeCents)}
                    </td>
                    <td className="px-4 py-3 font-mono text-sm font-semibold whitespace-nowrap text-emerald-700">
                      {formatCents(p.netAmountCents)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <PaymentStatusBadge status={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
