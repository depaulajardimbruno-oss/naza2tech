/**
 * SOLICITAÇÕES DE APOIO (Secretaria / ADM) — pedidos de eventos futuros:
 *   Pedem atenção   líder pediu ajuste ou recusou (aceitar, editar e reenviar, pedir a outro, seguir sem)
 *   Aguardando      ainda sem resposta do líder
 *   Aprovados       já entram na agenda do mês do ministério
 */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { todayBR, hhmm } from "@/lib/format";
import { SUPPORT_LABEL, SUPPORT_VARIANT, rolesText, shortDate, type SupportRoleRow, type SupportStatus } from "@/lib/support";
import { loadMinistriesWithRoles } from "@/components/support/load";
import { AttentionActions, DeleteRequestButton } from "./request-actions";

type Row = {
  id: string;
  status: SupportStatus;
  note: string | null;
  response_note: string | null;
  respond_by: string | null;
  dismissed_at: string | null;
  responded_at: string | null;
  ministry: { id: string; name: string } | null;
  responder: { full_name: string } | null;
  event: { id: string; title: string; event_date: string; start_time: string } | null;
  roles: SupportRoleRow[];
};

export default async function SolicitacoesPage() {
  const supabase = await createClient();
  const today = todayBR();
  const [{ data }, ministries] = await Promise.all([
    supabase
      .from("support_requests")
      .select(
        "id, status, note, response_note, respond_by, dismissed_at, responded_at, ministry:ministries(id, name), responder:profiles!support_requests_responded_by_fkey(full_name), event:events!inner(id, title, event_date, start_time), roles:support_request_roles(ministry_role_id, quantity, offered, role:ministry_roles(name))",
      )
      .gte("event.event_date", today)
      .order("created_at"),
    loadMinistriesWithRoles(supabase),
  ]);
  const rows = ((data ?? []) as unknown as Row[]).sort((a, b) =>
    (a.event!.event_date + a.event!.start_time).localeCompare(b.event!.event_date + b.event!.start_time),
  );

  const attention = rows.filter((r) => (r.status === "ajuste" || r.status === "recusado") && !r.dismissed_at);
  const waiting = rows.filter((r) => r.status === "pendente");
  const approved = rows.filter((r) => r.status === "aprovado");
  const dismissed = rows.filter((r) => r.dismissed_at);

  // Por evento: ministérios que já têm pedido (para "pedir a outro").
  const askedBy = new Map<string, Set<string>>();
  for (const r of rows) {
    const s = askedBy.get(r.event!.id) ?? new Set<string>();
    if (r.ministry) s.add(r.ministry.id);
    askedBy.set(r.event!.id, s);
  }

  const head = (r: Row) => (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="font-medium">
          {r.ministry?.name} · <span className="font-normal">{r.event!.title}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          <Link
            href={`/secretaria?mes=${r.event!.event_date.slice(0, 7)}&dia=${r.event!.event_date}#detalhe-dia`}
            className="underline-offset-2 hover:underline"
          >
            {shortDate(r.event!.event_date)} · {hhmm(r.event!.start_time)}
          </Link>
          {" · "}
          {r.status === "ajuste" ? (
            <>
              pediu {rolesText(r.roles)} · <span className="text-foreground">oferece {rolesText(r.roles, true)}</span>
            </>
          ) : (
            rolesText(r.roles)
          )}
        </p>
      </div>
      <Badge variant={SUPPORT_VARIANT[r.status]}>{SUPPORT_LABEL[r.status]}</Badge>
    </div>
  );

  return (
    <>
      <PageHeader title="Solicitações de apoio" description="Respostas dos líderes aos pedidos dos próximos eventos." />

      {!rows.length && (
        <EmptyState title="Nenhum pedido para eventos futuros" description="Crie um evento e peça apoio em Novo evento." />
      )}

      {attention.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-2 text-lg">Pedem sua atenção ({attention.length})</h2>
          <ul className="space-y-3">
            {attention.map((r) => {
              const ministry = ministries.find((m) => m.id === r.ministry?.id);
              return (
                <li key={r.id} className="space-y-3 rounded-xl border border-warning/50 bg-card p-4">
                  {head(r)}
                  {r.response_note && (
                    <blockquote className="rounded-lg bg-warning-tint px-3 py-2 text-sm text-warning-ink">
                      “{r.response_note}”{r.responder ? ` — ${r.responder.full_name.split(" ")[0]}` : ""}
                    </blockquote>
                  )}
                  <AttentionActions
                    requestId={r.id}
                    status={r.status}
                    eventId={r.event!.id}
                    eventTitle={r.event!.title}
                    roles={ministry?.roles ?? []}
                    current={Object.fromEntries(r.roles.map((x) => [x.ministry_role_id, x.offered ?? x.quantity]))}
                    others={ministries.filter((m) => !askedBy.get(r.event!.id)?.has(m.id))}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {waiting.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-2 text-lg">Aguardando líder ({waiting.length})</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {waiting.map((r) => (
              <li key={r.id} className="space-y-1 p-4">
                {head(r)}
                <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
                  <span>{r.respond_by ? `Prazo: ${shortDate(r.respond_by)}` : "Sem prazo"}</span>
                  <DeleteRequestButton requestId={r.id} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {approved.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-2 text-lg">Aprovados ({approved.length})</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {approved.map((r) => (
              <li key={r.id} className="p-4">
                {head(r)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {dismissed.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg text-muted-foreground">Seguiram sem esse apoio</h2>
          <ul className="divide-y rounded-xl border bg-card opacity-80">
            {dismissed.map((r) => (
              <li key={r.id} className="p-4">
                {head(r)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
