"use client";
/**
 * Controles da tela de DISPONIBILIDADE (voluntário):
 *   EventToggle  -> botão "Posso / Não posso" de um evento
 *   PeriodForm   -> adicionar período fora (de/até + motivo opcional)
 */
import { useActionState, useEffect, useRef, useTransition } from "react";
import { toast } from "sonner";
import { CheckIcon, Loader2Icon, XIcon } from "lucide-react";
import { addPeriod, setEventUnavailable } from "@/lib/actions/availability";
import type { ActionState } from "@/lib/actions/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/forms/submit-button";
import { FormMessage } from "@/components/forms/form-message";
import { cn } from "@/lib/utils";

export function EventToggle({ eventId, unavailable, locked }: { eventId: string; unavailable: boolean; locked?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={locked || pending}
      aria-pressed={unavailable}
      className={cn(
        "min-w-28 rounded-full",
        unavailable
          ? "border-destructive/50 bg-danger-tint text-danger-ink hover:bg-destructive/15"
          : "border-success/60 bg-success-tint text-success-ink hover:bg-success/20"
      )}
      onClick={() =>
        start(async () => {
          const r = await setEventUnavailable(eventId, !unavailable);
          if (r.error) toast.error(r.error);
        })
      }
    >
      {pending ? <Loader2Icon className="animate-spin" /> : unavailable ? <XIcon /> : <CheckIcon />}
      {unavailable ? "Não posso" : "Posso"}
    </Button>
  );
}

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
