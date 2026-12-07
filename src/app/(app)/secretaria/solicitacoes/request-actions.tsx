"use client";
/** Ações da Secretaria sobre um pedido que pede atenção (ajuste ou recusa). */
import { useActionState, useState } from "react";
import { acceptAdjustment, deleteRequest, dismissRequest, resendRequest } from "@/lib/actions/support";
import type { ActionState } from "@/lib/actions/types";
import { ActionButton } from "@/components/forms/action-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/forms/submit-button";
import { FormMessage } from "@/components/forms/form-message";
import { RolesPicker, toRoles, type Counts } from "@/components/support/roles-picker";
import { RequestSupportDialog } from "@/components/support/request-support-dialog";
import type { MinistryWithRoles } from "@/components/support/load";
import type { SupportStatus } from "@/lib/support";

export function AttentionActions({
  requestId,
  status,
  eventId,
  eventTitle,
  roles,
  current,
  others,
}: {
  requestId: string;
  status: SupportStatus;
  eventId: string;
  eventTitle: string;
  roles: { id: string; name: string }[];
  current: Counts;
  others: MinistryWithRoles[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {status === "ajuste" && (
        <ActionButton size="sm" action={() => acceptAdjustment(requestId)}>
          Aceitar ajuste
        </ActionButton>
      )}
      <ResendDialog requestId={requestId} roles={roles} current={current} />
      <RequestSupportDialog eventId={eventId} eventTitle={eventTitle} ministries={others} label="Pedir a outro ministério" />
      <ActionButton
        size="sm"
        variant="ghost"
        action={() => dismissRequest(requestId)}
        confirm="Seguir sem o apoio deste ministério neste evento?"
      >
        Seguir sem esse apoio
      </ActionButton>
    </div>
  );
}

function ResendDialog({ requestId, roles, current }: { requestId: string; roles: { id: string; name: string }[]; current: Counts }) {
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<Counts>(current);
  const [state, action] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const r = await resendRequest(prev, fd);
    if (r.ok) setOpen(false);
    return r;
  }, {});
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Editar e reenviar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar pedido</DialogTitle>
        </DialogHeader>
        <form action={action} className="space-y-4">
          <input type="hidden" name="request_id" value={requestId} />
          <input type="hidden" name="roles" value={JSON.stringify(toRoles(counts))} />
          <div className="space-y-2">
            <Label>Quantas pessoas de cada função</Label>
            <RolesPicker roles={roles} value={counts} onChange={setCounts} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rr-note">Recado para o líder (opcional)</Label>
            <Textarea id="rr-note" name="note" rows={2} maxLength={500} />
          </div>
          <FormMessage error={state.error} />
          <DialogFooter>
            <SubmitButton pendingText="Enviando..." disabled={!toRoles(counts).length}>
              Reenviar ao líder
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteRequestButton({ requestId }: { requestId: string }) {
  return (
    <ActionButton size="sm" variant="ghost" action={() => deleteRequest(requestId)} confirm="Cancelar este pedido de apoio?">
      Cancelar pedido
    </ActionButton>
  );
}
