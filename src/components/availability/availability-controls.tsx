"use client";
/**
 * Controles da tela de DISPONIBILIDADE (voluntário):
 *   PeriodForm   -> adicionar período fora (de/até + motivo opcional)
 */
import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { addPeriod } from "@/lib/actions/availability";
import type { ActionState } from "@/lib/actions/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/forms/submit-button";
import { FormMessage } from "@/components/forms/form-message";

export function PeriodForm({ minDate }: { minDate: string }) {
  const [state, action] = useActionState<ActionState, FormData>(addPeriod, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      ref.current?.reset();
      toast.success(state.ok);
    }
  }, [state]);

  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="starts_on">De</Label>
          <Input id="starts_on" name="starts_on" type="date" min={minDate} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ends_on">Até</Label>
          <Input id="ends_on" name="ends_on" type="date" min={minDate} required />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="reason">Motivo (opcional, o líder vê)</Label>
        <Input id="reason" name="reason" maxLength={200} placeholder="Ex.: férias, viagem" />
      </div>
      <FormMessage error={state.error} />
      <SubmitButton size="sm" pendingText="Salvando...">
        Adicionar período
      </SubmitButton>
    </form>
  );
}
