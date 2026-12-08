import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  useAdminAddUser,
  getListAdminUsersQueryKey,
  type AdminAddUserInputPlanType,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

export function AddUserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const addUser = useAdminAddUser();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [planType, setPlanType] = useState<AdminAddUserInputPlanType>("premium");
  const [note, setNote] = useState("");

  function handleSubmit() {
    const trimmed = email.trim();
    if (!trimmed) {
      toast({ title: "Informe um e-mail.", variant: "destructive" });
      return;
    }
    addUser.mutate(
      { data: { email: trimmed, planType, note: note.trim() || undefined } },
      {
        onSuccess: (res) => {
          toast({ title: res.message ?? "Convite registrado." });
          queryClient.invalidateQueries({ queryKey: getListAdminUsersQueryKey() });
          setEmail(""); setNote(""); setPlanType("premium");
          onOpenChange(false);
        },
        onError: () => toast({ title: "Não foi possível adicionar o usuário.", variant: "destructive" }),
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Adicionar Aluno por E-mail</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Se o e-mail já estiver cadastrado, o plano é atualizado na hora. Caso contrário, o acesso é
            liberado automaticamente no primeiro login.
          </p>
          <div>
            <Label>E-mail</Label>
            <Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="aluno@email.com" />
          </div>
          <div>
            <Label>Plano</Label>
            <div className="flex gap-2 mt-1">
              {(["premium", "essential", "free"] as const).map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPlanType(p)}
                  className={`flex-1 py-2 rounded-xl border text-sm font-medium transition-all ${planType === p ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"}`}
                >
                  {p === "premium" ? "Completo VIP" : p === "essential" ? "Essencial" : "Grátis"}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label>Observação (opcional)</Label>
            <Input value={note} onChange={e => setNote(e.target.value)} placeholder="Ex.: aluno bolsista" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={addUser.isPending} data-testid="save-add-user">
            {addUser.isPending ? "Salvando..." : "Adicionar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
