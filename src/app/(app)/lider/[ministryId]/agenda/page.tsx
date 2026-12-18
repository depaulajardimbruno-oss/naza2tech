/**
 * AGENDA DO MÊS (líder / vice) — abre o mês para a equipe marcar "Posso / Não posso"
 * em cada evento que o ministério serve, até um prazo. Acompanha quem já respondeu.
 *   ?mes=YYYY-MM  (padrão: próximo mês)
 * Depois do prazo: Escala -> "Gerar escala sugerida" usa só quem marcou Posso.
 */
import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon, SparklesIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireScalesEnabled } from "@/lib/auth/scales";
import { closeAgenda } from "@/lib/actions/agenda";
import { formatDay, hhmm, monthTitle, shiftMonth, todayBR } from "@/lib/format";
import { shortDate } from "@/lib/support";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/components/forms/action-button";
import { EmptyState } from "@/components/layout/empty-state";
import { OpenAgendaForm } from "./open-agenda-form";

export default async function AgendaMesPage({ params, searchParams }: PageProps<"/lider/[ministryId]/agenda">) {
  const { ministryId } = await params;
  await requireScalesEnabled(ministryId);
  const sp = await searchParams;
  const today = todayBR();
  const mes = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : shiftMonth(today.slice(0, 7), 1);
  const [y, m] = mes.split("-").map(Number);
  const from = `${mes}-01`;
  const to = `${mes}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;

  const supabase = await createClient();
  const [{ data: events }, { data: win }, { data: members }] = await Promise.all([
    supabase.rpc("ministry_events", { p_ministry: ministryId, p_from: from, p_to: to }),
    supabase.from("agenda_windows").select("id, deadline, closed_at, opened_at").eq("ministry_id", ministryId).eq("month", from).maybeSingle(),
    supabase
      .from("ministry_members")
      .select("profile_id, profile:profiles(full_name, nickname, active)")
      .eq("ministry_id", ministryId),
  ]);
  const evs = events ?? [];
  const team = (members ?? [])
    .filter((x) => x.profile?.active !== false)
    .map((x) => ({ id: x.profile_id, name: x.profile?.nickname || x.profile?.full_name || "?" }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const { data: answers } = evs.length
    ? await supabase
        .from("availability_responses")
        .select("profile_id, event_id, available")
        .eq("ministry_id", ministryId)
        .in(
          "event_id",
          evs.map((e) => e.id),
        )
    : { data: [] as { profile_id: string; event_id: string; available: boolean }[] };

  const nameOf = new Map(team.map((t) => [t.id, t.name]));
  const answeredBy = new Set((answers ?? []).map((a) => a.profile_id));
  const missing = team.filter((t) => !answeredBy.has(t.id));
  const status = !win ? "fechada-nunca" : win.closed_at || win.deadline < today ? "encerrada" : "aberta";
  const defaultDeadline = (() => {
    const d = `${shiftMonth(mes, -1)}-20`;
    return d > today ? d : todayBR(5);
  })();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl">{monthTitle(mes)}</h2>
        <div className="flex items-center gap-1">
          <Button asChild variant="ghost" size="icon" aria-label="Mês anterior">
            <Link href={`?mes=${shiftMonth(mes, -1)}`}>
              <ChevronLeftIcon />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon" aria-label="Próximo mês">
            <Link href={`?mes=${shiftMonth(mes, 1)}`}>
              <ChevronRightIcon />
            </Link>
          </Button>
        </div>
      </div>

      <section className="space-y-3 rounded-card border bg-card p-4 md:p-5">
        {status === "aberta" ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">Agenda aberta até {shortDate(win!.deadline)}</p>
                <p className="text-sm text-muted-foreground">
                  {team.length - missing.length} de {team.length} responderam
                </p>
              </div>
              <Badge variant="success">Aberta</Badge>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-success"
                style={{ width: `${team.length ? Math.round(((team.length - missing.length) / team.length) * 100) : 0}%` }}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <OpenAgendaForm ministryId={ministryId} month={mes} defaultDeadline={win!.deadline} label="Mudar prazo" variant="outline" />
              <ActionButton
                variant="ghost"
                confirm="Fechar a agenda agora? A equipe não consegue mais mudar."
                action={async () => {
                  "use server";
                  return closeAgenda(ministryId, win!.id);
                }}
              >
                Fechar agora
              </ActionButton>
            </div>
          </>
        ) : status === "encerrada" ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">Agenda encerrada</p>
              <p className="text-sm text-muted-foreground">
                {team.length - missing.length} de {team.length} responderam. Já dá para montar a escala.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href={`/lider/${ministryId}/escalas?mes=${mes}`}>
                  <SparklesIcon /> Montar escala
                </Link>
              </Button>
              <OpenAgendaForm ministryId={ministryId} month={mes} defaultDeadline={todayBR(3)} label="Reabrir" variant="outline" />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">Agenda ainda não aberta</p>
              <p className="text-sm text-muted-foreground">
                {evs.length
                  ? `${evs.length} evento(s) neste mês. Ao abrir, a equipe recebe o aviso no WhatsApp.`
                  : "Nenhum evento do ministério neste mês ainda."}
              </p>
            </div>
            {evs.length > 0 && <OpenAgendaForm ministryId={ministryId} month={mes} defaultDeadline={defaultDeadline} label="Abrir agenda" />}
          </div>
        )}
      </section>

      {evs.length ? (
        <section>
          <h3 className="mb-2 font-sans text-sm font-medium text-muted-foreground">Eventos do mês · quem pode</h3>
          <ul className="divide-y rounded-xl border bg-card">
            {evs.map((e) => {
              const here = (answers ?? []).filter((a) => a.event_id === e.id);
              const yes = here.filter((a) => a.available).map((a) => nameOf.get(a.profile_id) ?? "?");
              const no = here.filter((a) => !a.available).length;
              return (
                <li key={e.id} className="p-3">
                  <details>
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0">
                        <span className="font-medium">{e.title}</span>
                        <span className="block text-sm text-muted-foreground">
                          {formatDay(e.event_date)} · {hhmm(e.start_time)}
                        </span>
                      </span>
                      <span className="flex gap-1.5 text-xs">
                        <Badge variant={yes.length ? "success" : "outline"}>{yes.length} podem</Badge>
                        {no > 0 && <Badge variant="secondary">{no} não</Badge>}
                      </span>
                    </summary>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {yes.length ? `Podem: ${yes.sort().join(", ")}` : "Ninguém marcou Posso ainda."}
                    </p>
                  </details>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <EmptyState
          title="Nenhum evento neste mês"
          description="Aprove os pedidos da Secretaria (aba Pedidos) ou cadastre eventos do ministério."
        />
      )}

      {status !== "fechada-nunca" && missing.length > 0 && (
        <section>
          <h3 className="mb-2 font-sans text-sm font-medium text-muted-foreground">Ainda não responderam ({missing.length})</h3>
          <p className="text-sm">{missing.map((t) => t.name).join(", ")}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Dois dias antes do prazo eles recebem um lembrete no WhatsApp. Sem resposta, entendemos que não estão disponíveis.
          </p>
        </section>
      )}
    </div>
  );
}
