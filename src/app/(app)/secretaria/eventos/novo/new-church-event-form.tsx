"use client";
/**
 * Formulário do evento + apoio. Cada ministério marcado vira um pedido (support_requests)
 * com as quantidades por função. Ao salvar, volta ao calendário no dia do evento.
 */
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createChurchEvent } from "@/lib/actions/support";
import type { ActionState } from "@/lib/actions/types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/forms/submit-button";
import { FormMessage } from "@/components/forms/form-message";
import { RolesPicker, toRoles, type Counts } from "@/components/support/roles-picker";
import type { MinistryWithRoles } from "@/components/support/load";
import { cn } from "@/lib/utils";

export function NewChurchEventForm({ ministries, defaultDate }: { ministries: MinistryWithRoles[]; defaultDate: string }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Record<string, Counts>>({});
  const [date, setDate] = useState(defaultDate);

  const requests = Object.entries(picked)
    .map(([ministry_id, c]) => ({ ministry_id, roles: toRoles(c) }))
    .filter((r) => r.roles.length);
  const incomplete = Object.entries(picked).filter(([, c]) => !toRoles(c).length).length;

  const [state, action] = useActionState<ActionState, FormData>(async (prev, fd) => {
    const r = await createChurchEvent(prev, fd);
    if (r.ok) {
      toast.success(r.ok);
      const d = String(fd.get("event_date"));
      router.push(`/secretaria?mes=${d.slice(0, 7)}&dia=${d}#detalhe-dia`);
    }
    return r;
  }, {});

  const toggle = (id: string) =>
    setPicked((p) => {
      const n = { ...p };
      if (n[id]) delete n[id];
      else n[id] = {};
      return n;
    });

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <input type="hidden" name="requests" value={JSON.stringify(requests)} />

      <section className="space-y-4 rounded-card border bg-card p-5">
        <h2 className="text-lg">Dados do evento</h2>
        <div className="space-y-2">
          <Label htmlFor="title">Nome do evento</Label>
          <Input id="title" name="title" placeholder="Ex.: Conferência de Jovens" required autoFocus />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="col-span-2 space-y-2 sm:col-span-1">
            <Label htmlFor="event_date">Data</Label>
            <Input id="event_date" name="event_date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="start_time">Início</Label>
            <Input id="start_time" name="start_time" type="time" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="end_time">Fim</Label>
            <Input id="end_time" name="end_time" type="time" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="arrival_time">Equipe chega</Label>
            <Input id="arrival_time" name="arrival_time" type="time" />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="notes">Local e observações (opcional)</Label>
          <Textarea id="notes" name="notes" rows={3} maxLength={500} placeholder="Ex.: Templo principal. Ensaio às 15h." />
        </div>
      </section>

      <section className="space-y-4 rounded-card border bg-card p-5">
        <div>
          <h2 className="text-lg">Ministérios de apoio</h2>
          <p className="text-sm text-muted-foreground">Marque quem precisa ajudar e quantas pessoas de cada função.</p>
        </div>
        <ul className="space-y-2">
          {ministries.map((m) => {
            const on = !!picked[m.id];
            return (
              <li key={m.id} className={cn("rounded-xl border p-3", on && "border-primary/50 bg-accent/30")}>
                <label className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={on} onChange={() => toggle(m.id)} className="size-4 accent-primary" />
                  <span className="font-medium">{m.name}</span>
                  {on && (
                    <span className="ml-auto text-xs text-muted-foreground">
                      {toRoles(picked[m.id]).reduce((s, r) => s + r.quantity, 0)} pessoa(s)
                    </span>
                  )}
                </label>
                {on && (
                  <div className="mt-3 border-t pt-3">
                    <RolesPicker roles={m.roles} value={picked[m.id]} onChange={(c) => setPicked((p) => ({ ...p, [m.id]: c }))} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="respond_by">Prazo para os líderes responderem</Label>
            <Input id="respond_by" name="respond_by" type="date" max={date || undefined} />
          </div>
        </div>

        <div className="rounded-xl bg-muted p-3 text-sm">
          <p className="mb-1 font-medium">Resumo do pedido</p>
          {requests.length ? (
            <ul className="space-y-0.5 text-muted-foreground">
              {requests.map((r) => {
                const m = ministries.find((x) => x.id === r.ministry_id)!;
                return (
                  <li key={r.ministry_id}>
                    <span className="text-foreground">{m.name}:</span>{" "}
                    {r.roles.map((x) => `${x.quantity} ${m.roles.find((y) => y.id === x.role_id)?.name}`).join(", ")}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-muted-foreground">Nenhum ministério marcado. O evento entra como culto de rotina.</p>
          )}
          {incomplete > 0 && (
            <p className="mt-1 text-warning-ink">{incomplete} ministério(s) marcado(s) sem quantidade; não serão pedidos.</p>
          )}
        </div>

        <FormMessage error={state.error} />
        <SubmitButton pendingText="Enviando..." className="w-full sm:w-auto">
          {requests.length ? "Salvar e enviar pedidos" : "Salvar evento"}
        </SubmitButton>
      </section>
    </form>
  );
}
