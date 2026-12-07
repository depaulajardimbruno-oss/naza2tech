/**
 * PEDIDOS RECEBIDOS (líder / vice) — pedidos de apoio da Secretaria para o ministério.
 * Pendentes primeiro, com Aprovar / Ajustar / Recusar. Depois, o histórico dos próximos eventos.
 * Aprovado = o evento entra na Agenda do mês e na Escala do ministério.
 */
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { formatDay, hhmm, todayBR } from "@/lib/format";
import { SUPPORT_LABEL, SUPPORT_VARIANT, rolesText, shortDate, type SupportRoleRow, type SupportStatus } from "@/lib/support";
import { RespondRequest } from "./respond-request";

type Row = {
  id: string;
  status: SupportStatus;
  note: string | null;
  response_note: string | null;
  respond_by: string | null;
  dismissed_at: string | null;
  requester: { full_name: string } | null;
  event: { id: string; title: string; event_date: string; start_time: string; end_time: string | null; arrival_time: string | null; notes: string | null } | null;
  roles: SupportRoleRow[];
};

export default async function PedidosPage({ params }: PageProps<"/lider/[ministryId]/pedidos">) {
  const { ministryId } = await params;
  const supabase = await createClient();
  const today = todayBR();
  const { data } = await supabase
    .from("support_requests")
    .select(
      "id, status, note, response_note, respond_by, dismissed_at, requester:profiles!support_requests_requested_by_fkey(full_name), event:events!inner(id, title, event_date, start_time, end_time, arrival_time, notes), roles:support_request_roles(ministry_role_id, quantity, offered, role:ministry_roles(name))",
    )
    .eq("ministry_id", ministryId)
    .gte("event.event_date", today);
  const rows = ((data ?? []) as unknown as Row[]).sort((a, b) =>
    (a.event!.event_date + a.event!.start_time).localeCompare(b.event!.event_date + b.event!.start_time),
  );
  const pending = rows.filter((r) => r.status === "pendente");
  const answered = rows.filter((r) => r.status !== "pendente");

  if (!rows.length)
    return (
      <EmptyState
        title="Nenhum pedido da Secretaria"
        description="Quando a Secretaria pedir apoio do ministério para um evento, ele aparece aqui e você recebe no WhatsApp."
      />
    );

  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-2 text-lg">Para responder ({pending.length})</h2>
        {pending.length ? (
          <ul className="space-y-3">
            {pending.map((r) => {
              const e = r.event!;
              const late = r.respond_by && r.respond_by < today;
              return (
                <li key={r.id} className="space-y-3 rounded-card border bg-card p-4 md:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-lg leading-tight">{e.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {formatDay(e.event_date)} · {hhmm(e.start_time)}
                        {e.end_time ? `–${hhmm(e.end_time)}` : ""}
                        {e.arrival_time ? ` · equipe chega ${hhmm(e.arrival_time)}` : ""}
                      </p>
                    </div>
                    {r.respond_by && (
                      <Badge variant={late ? "destructive" : "warning"}>
                        {late ? "Prazo vencido" : `Responder até ${shortDate(r.respond_by)}`}
                      </Badge>
                    )}
                  </div>
                  <div className="rounded-xl bg-muted p-3 text-sm">
                    <p>
                      <span className="text-muted-foreground">Precisa de:</span>{" "}
                      <span className="font-medium">{rolesText(r.roles)}</span>
                    </p>
                    {e.notes && <p className="mt-1 text-muted-foreground">{e.notes}</p>}
                    {r.note && (
                      <p className="mt-1">
                        “{r.note}”
                        {r.requester ? <span className="text-muted-foreground"> — {r.requester.full_name.split(" ")[0]}</span> : null}
                      </p>
                    )}
                  </div>
                  <RespondRequest
                    requestId={r.id}
                    ministryId={ministryId}
                    roles={r.roles.map((x) => ({ id: x.ministry_role_id, name: x.role?.name ?? "?", quantity: x.quantity }))}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Tudo respondido.</p>
        )}
      </section>

      {answered.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg">Já respondidos</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {answered.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 p-4">
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{r.event!.title}</p>
                  <p className="text-muted-foreground">
                    {shortDate(r.event!.event_date)} · {hhmm(r.event!.start_time)} ·{" "}
                    {r.status === "ajuste" ? `oferecido: ${rolesText(r.roles, true)}` : rolesText(r.roles)}
                  </p>
                  {r.response_note && <p className="text-muted-foreground">Seu motivo: {r.response_note}</p>}
                </div>
                <Badge variant={SUPPORT_VARIANT[r.status]}>
                  {r.status === "ajuste" ? "Ajuste enviado" : r.dismissed_at ? "Seguiu sem apoio" : SUPPORT_LABEL[r.status]}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
