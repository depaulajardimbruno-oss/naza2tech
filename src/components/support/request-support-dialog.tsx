"use client";
/** "Pedir apoio": escolhe um ministério e quantas pessoas de cada função para um evento que já existe. */
import { useActionState, useState } from "react";
import { HandHelpingIcon } from "lucide-react";
import { requestSupport } from "@/lib/actions/support";
import type { ActionState } from "@/lib/actions/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/select";
import { SubmitButton } from "@/components/forms/submit-button";
import { FormMessage } from "@/components/forms/form-message";
import { RolesPicker, toRoles, type Counts } from "./roles-picker";
import type { MinistryWithRoles } from "./load";

export function RequestSupportDialog({
  eventId,
  eventTitle,
  ministries,
  label = "Pedir apoio",
}: {
  eventId: string;
  eventTitle: string;
  ministries: MinistryWithRoles[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [ministryId, setMinistryId] = useState("");
  const [counts, setCounts] = useState<Counts>({});
  const [state, action] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const r = await requestSupport(prev, fd);
    if (r.ok) {
      setOpen(false);
      setMinistryId("");
      setCounts({});
    }
    return r;
  }, {});
  const ministry = ministries.find((m) => m.id === ministryId);
  if (!ministries.length) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <HandHelpingIcon /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pedir apoio</DialogTitle>
          <DialogDescription>{eventTitle}</DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-4">
          <input type="hidden" name="event_id" value={eventId} />
          <input type="hidden" name="roles" value={JSON.stringify(toRoles(counts))} />
          <div className="space-y-2">
            <Label htmlFor="rs-ministry">Ministério</Label>
            <NativeSelect
              id="rs-ministry"
              name="ministry_id"
              value={ministryId}
              onChange={(e) => {
                setMinistryId(e.target.value);
                setCounts({});
              }}
              required
            >
              <option value="">Escolha…</option>
              {ministries.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </NativeSelect>
          </div>
          {ministry && (
            <div className="space-y-2">
              <Label>Quantas pessoas de cada função</Label>
              <RolesPicker roles={ministry.roles} value={counts} onChange={setCounts} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="rs-by">Responder até</Label>
              <Input id="rs-by" name="respond_by" type="date" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="rs-note">Recado para o líder (opcional)</Label>
            <Textarea id="rs-note" name="note" rows={2} maxLength={500} />
          </div>
          <FormMessage error={state.error} />
          <DialogFooter>
            <SubmitButton pendingText="Enviando..." disabled={!ministry || !toRoles(counts).length}>
              Enviar ao líder
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
