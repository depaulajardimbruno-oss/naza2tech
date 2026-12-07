"use client";
/** Abrir (ou reabrir / mudar o prazo) a agenda do mês: escolhe o prazo e confirma. */
import { useActionState, useState } from "react";
import { toast } from "sonner";
import { openAgenda } from "@/lib/actions/agenda";
import type { ActionState } from "@/lib/actions/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/forms/submit-button";
import { FormMessage } from "@/components/forms/form-message";

export function OpenAgendaForm({
  ministryId,
  month,
  defaultDeadline,
  label,
  variant = "default",
}: {
  ministryId: string;
  month: string;
  defaultDeadline: string;
  label: string;
  variant?: "default" | "outline";
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const r = await openAgenda(prev, fd);
    if (r.ok) {
      toast.success(r.ok);
      setOpen(false);
    }
    return r;
  }, {});
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant}>{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            A equipe marca em quais eventos pode servir até o prazo. Quem tem telefone recebe o aviso no WhatsApp.
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-4">
          <input type="hidden" name="ministry_id" value={ministryId} />
          <input type="hidden" name="month" value={month} />
          <div className="space-y-2">
            <Label htmlFor="deadline">Responder até</Label>
            <Input id="deadline" name="deadline" type="date" defaultValue={defaultDeadline} required />
          </div>
          <FormMessage error={state.error} />
          <DialogFooter>
            <SubmitButton pendingText="Abrindo...">Confirmar e avisar a equipe</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
