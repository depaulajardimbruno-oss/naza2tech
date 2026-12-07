/**
 * DISPONIBILIDADE (voluntário): marca quando NÃO pode servir.
 * Sem marcação = disponível. Três jeitos de marcar:
 *   1. Períodos fora (férias, viagem)      -> todos os eventos entre as datas
 *   2. Cultos fixos que não serve           -> toda ocorrência do culto
 *   3. Evento a evento (próximas 8 semanas) -> "Posso / Não posso"
 * O líder vê isso ao montar a escala (aviso, não bloqueio) e em Pendências.
 */
import { Trash2Icon } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDay, hhmm, todayBR } from "@/lib/format";
import { removeUnavailability, setTemplateUnavailable } from "@/lib/actions/availability";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ActionButton } from "@/components/forms/action-button";
import { ActionSwitch } from "@/components/forms/action-switch";
import { EventToggle, PeriodForm } from "@/components/availability/availability-controls";

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const weekday = (date: string) => new Date(`${date}T12:00:00`).getDay();
const ddmmyy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export default async function DisponibilidadePage() {
  const s = await requireSession();
  const supabase = await createClient();
  const today = todayBR();
  const ministryIds = s.memberships.map((m) => m.ministry_id);

  if (!ministryIds.length)
    return (
      <>
        <PageHeader title="Disponibilidade" />
        <EmptyState
          title="Você ainda não está em nenhum ministério"
          description="Quando o líder incluir você, os eventos aparecem aqui para marcar sua disponibilidade."
        />
      </>
    );

  const inMine = `ministry_id.is.null,ministry_id.in.(${ministryIds.join(",")})`;
  const [{ data: events }, { data: templates }, { data: mine }, { data: scheduled }] = await Promise.all([
    supabase
      .from("events")
      .select("id, title, event_date, start_time, ministry:ministries(name)")
      .or(inMine)
      .gte("event_date", today)
      .lte("event_date", todayBR(56))
      .order("event_date")
      .order("start_time"),
    supabase
      .from("event_templates")
      .select("id, title, weekday, start_time, ministry:ministries(name)")
      .eq("active", true)
      .or(inMine)
      .order("weekday")
      .order("start_time"),
    supabase
      .from("unavailability")
      .select("id, kind, event_id, template_id, starts_on, ends_on, reason")
      .eq("profile_id", s.userId),
    supabase
      .from("schedules")
      .select("event_id")
      .in(
        "ministry_member_id",
        s.memberships.map((m) => m.id)
      )
      .eq("published", true),
  ]);

  const rows = mine ?? [];
  const periods = rows
    .filter((u) => u.kind === "periodo" && u.ends_on! >= today)
    .sort((a, b) => a.starts_on!.localeCompare(b.starts_on!));
  const offTemplates = new Set(rows.filter((u) => u.kind === "recorrente").map((u) => u.template_id));
  const offEvents = new Set(rows.filter((u) => u.kind === "evento").map((u) => u.event_id));
  const scheduledEvents = new Set((scheduled ?? []).map((x) => x.event_id));
  // Mesma chave do banco: título + dia da semana + horário de início.
  const offTemplateKeys = new Set(
    (templates ?? []).filter((t) => offTemplates.has(t.id)).map((t) => `${t.title}|${t.weekday}|${t.start_time}`)
  );

  const list = (events ?? []).map((e) => {
    const period = periods.find((p) => e.event_date >= p.starts_on! && e.event_date <= p.ends_on!);
    const byTemplate = offTemplateKeys.has(`${e.title}|${weekday(e.event_date)}|${e.start_time}`);
    const note = period
      ? `No período ${period.reason ? `"${period.reason}"` : `${ddmmyy(period.starts_on!)} a ${ddmmyy(period.ends_on!)}`}`
      : byTemplate
        ? "Culto fixo marcado acima"
        : null;
    return { ...e, locked: !!note, note, unavailable: !!note || offEvents.has(e.id), scheduled: scheduledEvents.has(e.id) };
  });
  const offCount = list.filter((e) => e.unavailable).length;

  return (
    <>
      <PageHeader
        title="Disponibilidade"
        description="Marque só quando NÃO puder servir. Sem marcação, você está disponível. Seus líderes veem isso ao montar a escala."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Períodos fora</CardTitle>
            <CardDescription>Férias, viagem, plantão: todos os eventos entre as datas.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {periods.length > 0 && (
              <ul className="divide-y rounded-lg border">
                {periods.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <div>
                      <p className="font-medium">
                        {ddmmyy(p.starts_on!)} a {ddmmyy(p.ends_on!)}
                      </p>
                      {p.reason && <p className="text-xs text-muted-foreground">{p.reason}</p>}
                    </div>
                    <ActionButton
                      variant="ghost"
                      size="icon"
                      aria-label="Remover período"
                      confirm="Remover este período?"
                      action={async () => {
                        "use server";
                        return removeUnavailability(p.id);
                      }}
                    >
                      <Trash2Icon className="text-muted-foreground" />
                    </ActionButton>
                  </li>
                ))}
              </ul>
            )}
            <PeriodForm minDate={today} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Cultos fixos que não sirvo</CardTitle>
            <CardDescription>Ligue para ficar indisponível em todas as ocorrências.</CardDescription>
          </CardHeader>
          <CardContent>
            {templates?.length ? (
              <ul className="divide-y rounded-lg border">
                {templates.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                    <span>
                      {WEEKDAYS[t.weekday]} {hhmm(t.start_time)} · {t.title}
                      {t.ministry?.name && <span className="text-muted-foreground"> ({t.ministry.name})</span>}
                    </span>
                    <ActionSwitch
                      checked={offTemplates.has(t.id)}
                      label={`Não sirvo em ${t.title}`}
                      action={async (next) => {
                        "use server";
                        return setTemplateUnavailable(t.id, next);
                      }}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhum culto fixo cadastrado.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 flex items-center gap-2 text-xl">
        Próximas 8 semanas
        {offCount > 0 && <Badge variant="destructive">{offCount} indisponível(is)</Badge>}
      </h2>
      {list.length ? (
        <ul className="space-y-2">
          {list.map((e) => (
            <li
              key={e.id}
              className={
                "flex items-center justify-between gap-3 rounded-lg border bg-card px-4 py-3 " +
                (e.unavailable ? "border-destructive/40" : "") +
                (e.locked ? " opacity-80" : "")
              }
            >
              <div className="min-w-0">
                <p className="text-sm font-medium first-letter:uppercase">
                  {formatDay(e.event_date)} · {hhmm(e.start_time)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {e.title}
                  {e.ministry?.name && ` · ${e.ministry.name}`}
                </p>
                {e.note && <p className="text-xs text-warning-ink">{e.note}</p>}
                {e.scheduled && (
                  <p className="text-xs text-muted-foreground">
                    Você já está escalado: para avisar ausência, use &quot;Não posso&quot; em Minhas escalas.
                  </p>
                )}
              </div>
              <EventToggle eventId={e.id} unavailable={e.unavailable} locked={e.locked} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="Nenhum evento nas próximas 8 semanas" />
      )}
    </>
  );
}
