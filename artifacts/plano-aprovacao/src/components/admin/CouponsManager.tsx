import { useState } from "react";
import { Plus, Pencil, Trash2, Ticket } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  useListCoupons,
  useCreateCoupon,
  useUpdateCoupon,
  useDeleteCoupon,
  getListCouponsQueryKey,
  type CouponWithStats,
  type CouponInput,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { formatDate, formatCents } from "./shared";

type FormState = {
  code: string;
  description: string;
  discountType: "percent" | "fixed";
  discountValue: number;
  active: boolean;
  usageLimit: string;
  validUntil: string;
};

const EMPTY: FormState = {
  code: "",
  description: "",
  discountType: "percent",
  discountValue: 100,
  active: true,
  usageLimit: "",
  validUntil: "",
};

export function CouponsManager() {
  const { data: coupons, isLoading } = useListCoupons();
  const createCoupon = useCreateCoupon();
  const updateCoupon = useUpdateCoupon();
  const deleteCoupon = useDeleteCoupon();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);

  const list = (coupons as CouponWithStats[] | undefined) ?? [];
  const isPending = createCoupon.isPending || updateCoupon.isPending;

  function openCreate() {
    setEditId(null);
    setForm(EMPTY);
    setOpen(true);
  }

  function openEdit(c: CouponWithStats) {
    setEditId(c.id);
    setForm({
      code: c.code,
      description: c.description ?? "",
      discountType: c.discountType,
      discountValue: c.discountValue,
      active: c.active,
      usageLimit: c.usageLimit != null ? String(c.usageLimit) : "",
      validUntil: c.validUntil ? c.validUntil.slice(0, 10) : "",
    });
    setOpen(true);
  }

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: getListCouponsQueryKey() });
  }

  function handleSubmit() {
    if (!form.code.trim()) {
      toast({ title: "Informe um código.", variant: "destructive" });
      return;
    }
    const data: CouponInput = {
      code: form.code.trim().toUpperCase(),
      description: form.description.trim() || undefined,
      discountType: form.discountType,
      discountValue: form.discountValue,
      active: form.active,
      usageLimit: form.usageLimit.trim() ? parseInt(form.usageLimit) : null,
      validUntil: form.validUntil ? new Date(form.validUntil).toISOString() : null,
    };

    const onDone = (msg: string) => {
      toast({ title: msg });
      setOpen(false);
      invalidate();
    };

    if (editId != null) {
      updateCoupon.mutate({ id: editId, data }, {
        onSuccess: () => onDone("Cupom atualizado."),
        onError: () => toast({ title: "Não foi possível salvar.", variant: "destructive" }),
      });
    } else {
      createCoupon.mutate({ data }, {
        onSuccess: () => onDone("Cupom criado."),
        onError: () => toast({ title: "Não foi possível criar (código já existe?).", variant: "destructive" }),
      });
    }
  }

  function handleDelete(c: CouponWithStats) {
    if (!window.confirm(`Excluir o cupom ${c.code}?`)) return;
    deleteCoupon.mutate({ id: c.id }, {
      onSuccess: () => { toast({ title: "Cupom excluído." }); invalidate(); },
      onError: () => toast({ title: "Não foi possível excluir.", variant: "destructive" }),
    });
  }

  function discountLabel(c: CouponWithStats) {
    return c.discountType === "percent" ? `${c.discountValue}%` : formatCents(c.discountValue);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Cupons gerenciados aqui aparecem para resgate no app e no checkout da Wiapy.
        </p>
        <Button onClick={openCreate} data-testid="add-coupon">
          <Plus className="w-4 h-4 mr-2" /> Novo Cupom
        </Button>
      </div>

      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Ticket className="w-4 h-4" /> Cupons
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="p-4 space-y-3">
              {[0,1,2].map(i => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}
            </div>
          ) : list.length > 0 ? (
            <table className="w-full text-sm">
              <thead className="border-b bg-secondary/30">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Código</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Desconto</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap">Status</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap hidden md:table-cell">Usos</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap hidden lg:table-cell">Receita</th>
                  <th className="text-left px-4 py-3 font-medium text-muted-foreground whitespace-nowrap hidden xl:table-cell">Validade</th>
                  <th className="px-4 py-3 w-20" />
                </tr>
              </thead>
              <tbody>
                {list.map(c => (
                  <tr key={c.id} className="border-b hover:bg-secondary/20 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium">{c.code}</td>
                    <td className="px-4 py-3">{discountLabel(c)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={c.active ? "default" : "outline"} className="text-[10px]">
                        {c.active ? "Ativo" : "Inativo"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono hidden md:table-cell">
                      {c.usageCount}{c.usageLimit != null ? `/${c.usageLimit}` : ""}
                    </td>
                    <td className="px-4 py-3 font-mono hidden lg:table-cell">{formatCents(c.revenueCents)}</td>
                    <td className="px-4 py-3 text-muted-foreground text-xs hidden xl:table-cell">
                      {c.validUntil ? formatDate(c.validUntil) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 justify-end">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(c)}>
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleDelete(c)}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="p-8 text-center text-muted-foreground">Nenhum cupom cadastrado.</p>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editId != null ? "Editar Cupom" : "Novo Cupom"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Código</Label>
              <Input
                value={form.code}
                onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="ENCCEJA100"
                disabled={editId != null}
              />
            </div>
            <div>
              <Label>Descrição</Label>
              <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Tipo</Label>
                <div className="flex gap-2 mt-1">
                  {(["percent", "fixed"] as const).map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setForm(f => ({ ...f, discountType: t }))}
                      className={`flex-1 py-2 rounded-xl border text-sm font-medium transition-all ${form.discountType === t ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                    >
                      {t === "percent" ? "%" : "R$"}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <Label>{form.discountType === "percent" ? "Valor (%)" : "Valor (centavos)"}</Label>
                <Input
                  type="number"
                  value={form.discountValue}
                  onChange={e => setForm(f => ({ ...f, discountValue: parseInt(e.target.value) || 0 }))}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Limite de usos</Label>
                <Input
                  type="number"
                  value={form.usageLimit}
                  onChange={e => setForm(f => ({ ...f, usageLimit: e.target.value }))}
                  placeholder="Ilimitado"
                />
              </div>
              <div>
                <Label>Válido até</Label>
                <Input type="date" value={form.validUntil} onChange={e => setForm(f => ({ ...f, validUntil: e.target.value }))} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.active}
                onChange={e => setForm(f => ({ ...f, active: e.target.checked }))}
                className="h-4 w-4 rounded border-input"
              />
              Ativo
            </label>
            {form.discountType === "percent" && form.discountValue === 100 && (
              <p className="text-xs text-muted-foreground rounded-lg bg-primary/5 border border-primary/20 p-2">
                Cupons de 100% liberam o acesso Premium gratuitamente ao serem resgatados no app.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={handleSubmit} disabled={isPending} data-testid="save-coupon">
              {isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
