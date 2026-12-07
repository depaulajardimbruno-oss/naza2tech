"use client";
/**
 * Resposta do líder a um pedido: Aprovar (direto), Ajustar (quantas pessoas consegue + motivo)
 * ou Recusar (motivo). Ajuste e recusa abrem um painel abaixo dos botões.
 */
import { useActionState, useState } from "react";
import { CheckIcon } from "lucide-react";
import { toast } from "sonner";
import { respondSupport } from "@/lib/actions/support";
import type { ActionState } from "@/lib/actions/types";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/forms/submit-button";
import { FormMessage } from "@/components/forms/form-message";
import { RolesPicker, type Counts } from "@/components/support/roles-picker";

type Mode = null | "ajuste" | "recusado";

export function RespondRequest({
  requestId,
  ministryId,
  roles,
}: {
  requestId: string;
  ministryId: string;
  roles: { id: string; name: string; quantity: number }[];
}) {
  const [mode, setMode] = useState<Mode>(null);
  const [offers, setOffers] = useState<Counts>(Object.fromEntries(roles.map((r) => [r.id, r.quantity])));
  const [state, action] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const r = await respondSupport(prev, fd);
    if (r.ok) toast.success(r.ok);
    return r;
  }, {});

  const changed = roles.some((r) => (offers[r.id] ?? 0) !== r.quantity);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="request_id" value={requestId} />
      <input type="hidden" name="ministry_id" value={ministryId} />
      <input
        type="hidden"
        name="offers"
        value={JSON.stringify(mode === "ajuste" ? roles.map((r) => ({ role_id: r.id, offered: offers[r.id] ?? 0 })) : [])}
      />

      {mode === null ? (
        <div className="flex flex-wrap gap-2">
          <SubmitButton name="status" value="aprovado" pendingText="Aprovando...">
            <CheckIcon /> Aprovar
          </SubmitButton>
          <Button type="button" variant="outline" onClick={() => setMode("ajuste")}>
            Ajustar
          </Button>
          <Button type="button" variant="ghost" onClick={() => setMode("recusado")}>
            Recusar
          </Button>
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border p-3">
          <input type="hidden" name="status" value={mode} />
          {mode === "ajuste" && (
            <div className="space-y-2">
              <Label>Quantas pessoas você consegue mandar</Label>
              <RolesPicker roles={roles} value={offers} onChange={setOffers} />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor={`note-${requestId}`}>
              {mode === "ajuste" ? "Explique o ajuste para a Secretaria" : "Por que o ministério não consegue apoiar?"}
            </Label>
            <Textarea
              id={`note-${requestId}`}
              name="note"
              rows={2}
              maxLength={500}
              required
              placeholder={mode === "ajuste" ? "Ex.: no dia 23 só temos 1 operador de câmera." : "Ex.: a equipe toda estará no retiro."}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <SubmitButton pendingText="Enviando..." disabled={mode === "ajuste" && !changed}>
              {mode === "ajuste" ? "Enviar ajuste" : "Enviar recusa"}
            </SubmitButton>
            <Button type="button" variant="ghost" onClick={() => setMode(null)}>
              Voltar
            </Button>
          </div>
          {mode === "ajuste" && !changed && <p className="text-xs text-muted-foreground">Mude alguma quantidade para pedir ajuste.</p>}
        </div>
      )}
      <FormMessage error={state.error} />
    </form>
  );
}
