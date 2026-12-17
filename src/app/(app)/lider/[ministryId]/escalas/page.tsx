/**
 * MONTAR ESCALA (líder/vice) — só abre se o ministério usa escala.
 *
 * Mostra os eventos do mês (?mes=YYYY-MM; padrão: mês atual) que o ministério serve
 * (RPC ministry_events: do próprio ministério, cultos gerais da igreja e eventos de outros ministérios com pedido de apoio APROVADO).
 * Topo: "Gerar escala sugerida" (só quem marcou Posso, sem conflito, dividindo a carga)
 *       e "Publicar o mês" (convoca todos os rascunhos no WhatsApp).
 * Em cada evento: o que a Secretaria pediu, quem pode, equipe escalada (status), "+ Escalar" e "Publicar".
 * Rascunhos (published=false) só o líder vê; ao publicar, a equipe vê e responde.
 * ADM também vê "Outras pessoas" no seletor: ao escalar, a pessoa entra na equipe.
 * DISPONIBILIDADE: cada evento mostra "N de M disponíveis"; no seletor, quem marcou
 * que não pode vai para o grupo "Indisponíveis" (com o motivo). Escalar mesmo assim gera aviso.
 */
import Link from "next/link";
import { Trash2Icon, SendIcon, SparklesIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { suggestSchedule, publishMonth } from "@/lib/actions/agenda";
import { rolesText, type SupportRoleRow } from "@/lib/support";
import { createClient } from "@/lib/supabase/server";
import { requireScalesEnabled } from "@/lib/auth/scales";
import { getSession } from "@/lib/auth/session";
import { removeSchedule, publishEvent } from "@/lib/actions/schedules";
import { formatDay, hhmm, monthTitle, shiftMonth, todayBR } from "@/lib/format";
import { unavailabilityByEvent } from "@/lib/availability";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/components/forms/action-button";
import { EmptyState } from "@/components/layout/empty-state";
import { ScheduleStatusBadge } from "@/components/schedules/status-badge";
import {
  AssignForm,
  type MemberOption,
} from "@/components/schedules/assign-form";

export default async function EscalasPage({
  params,
  searchParams,
}: PageProps<"/lider/[ministryId]/escalas">) {
  const { ministryId } = await params;
  await requireScalesEnabled(ministryId);
  const sp = await searchParams;
  const today = todayBR();
  const mes = typeof sp.mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes) ? sp.mes : today.slice(0, 7);
  const [yy, mm] = mes.split("-").map(Number);
  const monthStart = `${mes}-01`;
  const monthEnd = `${mes}-${String(new Date(Date.UTC(yy, mm, 0)).getUTCDate()).padStart(2, "0")}`;

  const supabase = await createClient();
  const session = await getSession();

  const [{ data: events }, { data: members }, { data: roles }] =
    await Promise.all([
      supabase.rpc("ministry_events", {
        p_ministry: ministryId,
        p_from: monthStart < today ? today : monthStart,
        p_to: monthEnd,
      }),
      supabase
        .from("ministry_members")
        .select(
          "id, profile_id, ministry_role_id, profile:profiles(full_name, nickname, active)",
        )
        .eq("ministry_id", ministryId),
      supabase
        .from("ministry_roles")
        .select("id, name")
        .eq("ministry_id", ministryId)
        .order("name"),
    ]);

  const eventIds = (events ?? []).map((e) => e.id);
  const [{ data: schedules }, unavailable, { data: answers }, { data: requests }] = await Promise.all([
    eventIds.length
    ? supabase
        .from("schedules")
        .select(
          "id, event_id, ministry_member_id, status, published, decline_reason, swap_requested, role:ministry_roles(name), member:ministry_members(profile:profiles(full_name, nickname))",
        )
        .eq("ministry_id", ministryId)
        .in("event_id", eventIds)
    : Promise.resolve({ data: [] }),
    unavailabilityByEvent(supabase, eventIds),
    eventIds.length
      ? supabase
          .from("availability_responses")
          .select("profile_id, event_id, available")
          .eq("ministry_id", ministryId)
          .in("event_id", eventIds)
      : Promise.resolve({ data: [] as { profile_id: string; event_id: string; available: boolean }[] }),
    eventIds.length
      ? supabase
          .from("support_requests")
          .select("event_id, roles:support_request_roles(ministry_role_id, quantity, offered, role:ministry_roles(name))")
          .eq("ministry_id", ministryId)
          .eq("status", "aprovado")
          .in("event_id", eventIds)
      : Promise.resolve({ data: [] as { event_id: string; roles: SupportRoleRow[] }[] }),
  ]);
  // Disponibilidade marcada na Agenda do mês: evento -> profile -> Posso (true) / Não posso (false)
  const marked = new Map<string, Map<string, boolean>>();
  for (const a of answers ?? []) (marked.get(a.event_id) ?? marked.set(a.event_id, new Map()).get(a.event_id)!).set(a.profile_id, a.available);
  const needOf = new Map((requests ?? []).map((r) => [r.event_id, r.roles as SupportRoleRow[]]));

  const byEvent = new Map<string, NonNullable<typeof schedules>>();
  for (const s of schedules ?? [])
    byEvent.set(s.event_id, [...(byEvent.get(s.event_id) ?? []), s]);

  const options: MemberOption[] = (members ?? [])
    .filter((m) => m.profile?.active !== false)
    .map((m) => ({
      id: m.id,
      profileId: m.profile_id,
      name: m.profile?.nickname || m.profile?.full_name || "?",
      defaultRoleId: m.ministry_role_id,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  // ADM pode escalar qualquer pessoa ativa: quem não é da equipe vira "p:<id>" e entra ao ser escalado.
  if (session?.isAdmin) {
    const { data: people } = await supabase
      .from("profiles")
      .select("id, full_name, nickname")
      .eq("active", true);
    const inTeam = new Set((members ?? []).map((m) => m.profile_id));
    for (const p of (people ?? [])
      .filter((p) => !inTeam.has(p.id))
      .sort((a, b) => a.full_name.localeCompare(b.full_name, "pt-BR")))
      options.push({
        id: `p:${p.id}`,
        profileId: p.id,
        name: p.nickname || p.full_name,
        defaultRoleId: null,
        outside: true,
      });
  }

  const drafts = (schedules ?? []).filter((x) => !x.published).length;
  const nav = (
    <div className="flex flex-wrap items-center justify-between gap-2">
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
  );

  if (!events?.length)
    return (
      <div className="space-y-4">
        {nav}
        <EmptyState
          title="Nenhum evento no mês"
          description="Os cultos e os eventos com pedido de apoio aprovado aparecem aqui."
        />
      </div>
    );

  return (
    <div className="space-y-4">
      {nav}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border bg-card p-4">
        <p className="max-w-prose text-sm text-muted-foreground">
          A sugestão usa só quem marcou <span className="text-foreground">Posso</span> na Agenda do mês, sem conflito com
          outros ministérios, dividindo a carga. Fica como <Badge variant="outline">Rascunho</Badge> até você publicar.
        </p>
        <div className="flex flex-wrap gap-2">
          <ActionButton
            variant="outline"
            action={async () => {
              "use server";
              return suggestSchedule(ministryId, mes);
            }}
          >
            <SparklesIcon /> Gerar escala sugerida
          </ActionButton>
          {drafts > 0 && (
            <ActionButton
              confirm={`Publicar ${drafts} rascunho(s) e convocar cada pessoa no WhatsApp?`}
              action={async () => {
                "use server";
                return publishMonth(ministryId, mes);
              }}
            >
              <SendIcon /> Publicar o mês ({drafts})
            </ActionButton>
          )}
        </div>
      </div>

      {events.map((e) => {
        const team = byEvent.get(e.id) ?? [];
        const drafts = team.filter((s) => !s.published).length;
        // quem já está neste evento não aparece de novo no "Pessoa…"
        const taken = new Set(team.map((s) => s.ministry_member_id));
        // Disponibilidade da equipe neste evento (só quem é da equipe conta no "N de M").
        const off = new Map(unavailable.get(e.id) ?? new Map<string, string>());
        const answersHere = marked.get(e.id);
        for (const [pid, ok] of answersHere ?? []) if (!ok && !off.has(pid)) off.set(pid, "Marcou Não posso na agenda do mês");
        const teamOpts = options.filter((o) => !o.outside);
        const availableCount = answersHere
          ? teamOpts.filter((o) => answersHere.get(o.profileId) === true && !off.has(o.profileId)).length
          : teamOpts.filter((o) => !off.has(o.profileId)).length;
        const need = needOf.get(e.id);
        const memberProfile = new Map(options.map((o) => [o.id, o.profileId]));
        return (
          <Card key={e.id}>
            <CardHeader className="pb-2">
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                <span>
                  <span className="first-letter:uppercase text-muted-foreground font-normal">
                    {formatDay(e.event_date)} ·{" "}
                  </span>
                  {e.title}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    {hhmm(e.start_time)}
                    {e.end_time ? `–${hhmm(e.end_time)}` : ""}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                {teamOpts.length > 0 && (
                  <Badge
                    variant={availableCount === teamOpts.length ? "success" : availableCount * 2 < teamOpts.length ? "warning" : "outline"}
                    title={answersHere ? "Quem marcou Posso na agenda do mês" : "Quem não marcou indisponibilidade"}
                  >
                    {answersHere ? `${availableCount} ${availableCount === 1 ? "marcou" : "marcaram"} Posso` : `${availableCount} de ${teamOpts.length} disponíveis`}
                  </Badge>
                )}
                {drafts > 0 && (
                  <ActionButton
                    size="sm"
                    action={async () => {
                      "use server";
                      return publishEvent(ministryId, e.id);
                    }}
                  >
                    <SendIcon /> Publicar ({drafts})
                  </ActionButton>
                )}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {need && (
                <p className="text-sm text-muted-foreground">
                  Secretaria pediu: <span className="text-foreground">{rolesText(need, true)}</span>
                </p>
              )}
              {team.length > 0 && (
                <ul className="divide-y rounded-lg border">
                  {team.map((s) => (
                    <li
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-medium">
                          {s.member?.profile?.nickname ||
                            s.member?.profile?.full_name}
                        </span>
                        <span className="text-muted-foreground">
                          {" "}
                          · {s.role?.name}
                        </span>
                        {s.status !== "recusado" && off.has(memberProfile.get(s.ministry_member_id) ?? "") && (
                          <p className="text-xs text-warning-ink">
                            Indisponível: {off.get(memberProfile.get(s.ministry_member_id) ?? "")}
                          </p>
                        )}
                        {s.status === "recusado" && s.decline_reason && (
                          <p className="text-xs text-muted-foreground">
                            Motivo: {s.decline_reason}
                            {s.swap_requested && " · pediu troca"}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <ScheduleStatusBadge
                          status={s.status}
                          published={s.published}
                        />
                        <ActionButton
                          variant="ghost"
                          size="icon"
                          aria-label="Tirar da escala"
                          confirm="Tirar esta pessoa da escala?"
                          action={async () => {
                            "use server";
                            return removeSchedule(s.id, ministryId);
                          }}
                        >
                          <Trash2Icon className="text-muted-foreground" />
                        </ActionButton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <AssignForm
                ministryId={ministryId}
                eventId={e.id}
                members={options
                  .filter((o) => !taken.has(o.id))
                  .map((o) => ({ ...o, unavailable: off.get(o.profileId) }))}
                roles={roles ?? []}
              />
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
