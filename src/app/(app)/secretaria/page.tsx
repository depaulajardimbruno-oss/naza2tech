/**
 * AGENDA DA IGREJA (Secretaria / ADM) — calendário do mês com o status do apoio
 * de cada ministério em cada evento.
 *   ?mes=YYYY-MM   mês exibido      ?dia=YYYY-MM-DD   dia aberto no detalhe
 * Criar evento: /secretaria/eventos/novo. Pedidos que pedem atenção: /secretaria/solicitacoes.
 */
import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MonthCalendar } from "@/components/events/month-calendar";
import type { EventRow } from "@/components/events/events-list";
import { formatDay, hhmm, monthTitle, monthWeeks, shiftMonth, todayBR } from "@/lib/format";
import { SUPPORT_LABEL, SUPPORT_VARIANT, rolesText, type SupportRoleRow, type SupportStatus } from "@/lib/support";
import { RequestSupportDialog } from "@/components/support/request-support-dialog";
import { loadMinistriesWithRoles } from "@/components/support/load";

type Req = {
  id: string;
  status: SupportStatus;
  dismissed_at: string | null;
  ministry: { id: string; name: string } | null;
  roles: SupportRoleRow[];
};
type Ev = EventRow & { support: Req[] };

export default async function SecretariaPage({ searchParams }: PageProps<"/secretaria">) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const today = todayBR();
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(one(sp.mes)) ? one(sp.mes) : today.slice(0, 7);
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(one(sp.dia)) ? one(sp.dia) : null;

  const weeks = monthWeeks(mes);
  const from = weeks[0][0].date;
  const to = weeks[weeks.length - 1][6].date;

  const supabase = await createClient();
  const [{ data }, ministries] = await Promise.all([
    supabase
      .from("events")
      .select(
        "*, ministry:ministries(id, name), support:support_requests(id, status, dismissed_at, ministry:ministries(id, name), roles:support_request_roles(ministry_role_id, quantity, offered, role:ministry_roles(name)))",
      )
      .gte("event_date", from)
      .lte("event_date", to)
      .order("event_date")
      .order("start_time"),
    loadMinistriesWithRoles(supabase),
  ]);
  const events = (data ?? []) as unknown as Ev[];

  const byDate: Record<string, EventRow[]> = {};
  for (const e of events) (byDate[e.event_date] ??= []).push(e);

  const inMonth = events.filter((e) => e.event_date.startsWith(mes));
  const all = inMonth.flatMap((e) => e.support);
  const count = (s: SupportStatus) => all.filter((r) => r.status === s && !r.dismissed_at).length;
  const selectedEvents = dia ? events.filter((e) => e.event_date === dia) : [];
  const href = (over: Record<string, string>) => {
    const p = new URLSearchParams({ mes, ...(dia ? { dia } : {}), ...over });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/secretaria?${p}`;
  };

  return (
    <>
      <PageHeader title="Agenda da igreja" description="Eventos do mês e o apoio de cada ministério.">
        <Button asChild>
          <Link href={`/secretaria/eventos/novo${dia ? `?data=${dia}` : ""}`}>
            <PlusIcon /> Novo evento
          </Link>
        </Button>
      </PageHeader>

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(
          [
            ["Eventos no mês", inMonth.length, null],
            ["Aguardando líder", count("pendente"), null],
            ["Aprovados", count("aprovado"), null],
            ["Pedem atenção", count("ajuste") + count("recusado"), "/secretaria/solicitacoes"],
          ] as const
        ).map(([label, n, link]) => {
          const body = (
            <>
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="font-display text-2xl">{n}</p>
            </>
          );
          return link ? (
            <Link key={label} href={link} className="rounded-xl border bg-card p-3 hover:bg-accent/40">
              {body}
            </Link>
          ) : (
            <div key={label} className="rounded-xl border bg-card p-3">
              {body}
            </div>
          );
        })}
      </div>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xl">{monthTitle(mes)}</h2>
        <div className="flex items-center gap-1">
          <Button asChild variant="ghost" size="icon" aria-label="Mês anterior">
            <Link href={href({ mes: shiftMonth(mes, -1), dia: "" })}>
              <ChevronLeftIcon />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href={href({ mes: today.slice(0, 7), dia: today })}>Hoje</Link>
          </Button>
          <Button asChild variant="ghost" size="icon" aria-label="Próximo mês">
            <Link href={href({ mes: shiftMonth(mes, 1), dia: "" })}>
              <ChevronRightIcon />
            </Link>
          </Button>
        </div>
      </div>

      <MonthCalendar
        weeks={weeks}
        byDate={byDate}
        today={today}
        selected={dia}
        hrefFor={(date) => `${href({ dia: date })}#detalhe-dia`}
      />

      <div id="detalhe-dia" className="mt-6 scroll-mt-20">
        {!dia ? (
          <p className="text-sm text-muted-foreground">Toque em um dia para ver os eventos e o apoio dos ministérios.</p>
        ) : (
          <section>
            <h2 className="mb-2 font-sans text-sm font-medium tracking-normal text-muted-foreground">{formatDay(dia)}</h2>
            {selectedEvents.length ? (
              <ul className="divide-y rounded-xl border bg-card">
                {selectedEvents.map((e) => (
                  <li key={e.id} className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{e.title}</p>
                        <p className="text-sm text-muted-foreground">
                          {hhmm(e.start_time)}
                          {e.end_time ? ` – ${hhmm(e.end_time)}` : ""}
                          {e.arrival_time ? ` · equipe chega ${hhmm(e.arrival_time)}` : ""}
                          {e.ministry ? ` · ${e.ministry.name}` : ""}
                        </p>
                      </div>
                      {!e.ministry && (
                        <RequestSupportDialog
                          eventId={e.id}
                          eventTitle={e.title}
                          ministries={ministries.filter((m) => !e.support.some((r) => r.ministry?.id === m.id))}
                        />
                      )}
                    </div>
                    {e.support.length > 0 ? (
                      <ul className="space-y-1.5">
                        {e.support.map((r) => (
                          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                            <span>
                              <span className="font-medium">{r.ministry?.name}</span>
                              <span className="text-muted-foreground"> · {rolesText(r.roles, r.status === "ajuste")}</span>
                            </span>
                            <Badge variant={r.dismissed_at ? "outline" : SUPPORT_VARIANT[r.status]}>
                              {r.dismissed_at ? "Seguiu sem apoio" : SUPPORT_LABEL[r.status]}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      !e.ministry && (
                        <p className="text-sm text-muted-foreground">
                          Nenhum pedido de apoio. Os ministérios tratam como culto de rotina.
                        </p>
                      )
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhum evento neste dia.</p>
            )}
          </section>
        )}
      </div>
    </>
  );
}
