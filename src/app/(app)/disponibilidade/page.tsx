/**
 * DISPONIBILIDADE (voluntário).
 *
 * 1. AGENDAS ABERTAS: quando o líder abre o mês (agenda_windows), a pessoa marca
 *    "Posso / Não posso" em cada evento, separado por ministério (uma aba por agenda:
 *    ?agenda=<window id>). A escala sugerida usa só quem marcou Posso.
 *    Avisa quando marcou Posso em dois ministérios no mesmo horário.
 * 2. PERÍODOS FORA (férias, viagem): todos os eventos entre as datas.
 * 3. CULTOS FIXOS que não serve: toda ocorrência do culto.
 * O líder vê tudo isso ao montar a escala.
 */
import { Trash2Icon } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { hhmm, todayBR } from "@/lib/format";
import { removeUnavailability, setTemplateUnavailable } from "@/lib/actions/availability";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/layout/empty-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton } from "@/components/forms/action-button";
import { ActionSwitch } from "@/components/forms/action-switch";
import { PeriodForm } from "@/components/availability/availability-controls";
import { AgendaRows, type AgendaRow } from "@/components/availability/agenda-rows";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { monthTitle, shortWhen } from "@/lib/format";
import { shortDate } from "@/lib/support";

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const weekday = (date: string) => new Date(`${date}T12:00:00`).getDay();
const ddmmyy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export default async function DisponibilidadePage({ searchParams }: PageProps<"/disponibilidade">) {
  const sp = await searchParams;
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
  const [{ data: windows }, { data: templates }, { data: mine }, { data: answers }] = await Promise.all([
    supabase
      .from("agenda_windows")
      .select("id, ministry_id, month, deadline")
      .in("ministry_id", ministryIds)
      .is("closed_at", null)
      .gte("deadline", today)
      .order("month"),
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
    supabase.from("availability_responses").select("ministry_id, event_id, available").eq("profile_id", s.userId),
  ]);

  const marks = mine ?? [];
  const periods = marks
    .filter((u) => u.kind === "periodo" && u.ends_on! >= today)
    .sort((a, b) => a.starts_on!.localeCompare(b.starts_on!));
  const offTemplates = new Set(marks.filter((u) => u.kind === "recorrente").map((u) => u.template_id));
  // Mesma chave do banco: título + dia da semana + horário de início.
  const offTemplateKeys = new Set(
    (templates ?? []).filter((t) => offTemplates.has(t.id)).map((t) => `${t.title}|${t.weekday}|${t.start_time}`)
  );

  // ---- Agendas abertas: eventos de cada uma ----
  const nameOf = new Map(s.memberships.map((m) => [m.ministry_id, m.ministry.name]));
  const wins = await Promise.all(
    (windows ?? []).map(async (w) => {
      const [y, mo] = w.month.split("-").map(Number);
      const end = `${w.month.slice(0, 7)}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`;
      const { data } = await supabase.rpc("ministry_events", {
        p_ministry: w.ministry_id,
        p_from: w.month < today ? today : w.month,
        p_to: end,
      });
      return { ...w, name: nameOf.get(w.ministry_id) ?? "Ministério", events: data ?? [] };
    })
  );
  const multiMonth = new Set(wins.map((w) => w.month)).size > 1;
  const answerOf = new Map((answers ?? []).map((a) => [`${a.ministry_id}|${a.event_id}`, a.available]));
  const current = wins.find((w) => w.id === sp.agenda) ?? wins[0];

  let rows: AgendaRow[] = [];
  if (current) {
    // "Posso" em OUTRA agenda no mesmo horário (mesmo evento ou mesmo dia e hora).
    const yesElsewhere = new Map<string, string>();
    for (const w of wins) {
      if (w.ministry_id === current.ministry_id) continue;
      for (const e of w.events)
        if (answerOf.get(`${w.ministry_id}|${e.id}`) === true) yesElsewhere.set(`${e.event_date}|${e.start_time}`, w.name);
    }
    rows = current.events.map((e) => {
      const period = periods.find((p) => e.event_date >= p.starts_on! && e.event_date <= p.ends_on!);
      const byTemplate = offTemplateKeys.has(`${e.title}|${weekday(e.event_date)}|${e.start_time}`);
      return {
        eventId: e.id,
        day: shortWhen(e.event_date, e.start_time),
        title: e.title,
        value: answerOf.get(`${current.ministry_id}|${e.id}`) ?? null,
        clash: yesElsewhere.get(`${e.event_date}|${e.start_time}`) ?? null,
        note: period
          ? `Você marcou que está fora: ${period.reason || `${ddmmyy(period.starts_on!)} a ${ddmmyy(period.ends_on!)}`}`
          : byTemplate
            ? "Você marcou que não serve neste culto fixo"
            : null,
      };
    });
  }
  const done = rows.filter((r) => r.value !== null).length;

  return (
    <>
      {current ? (
        <section className="mb-10 space-y-4">
          <div className="space-y-1">
            <h1 className="font-display text-[28px] leading-tight tracking-tight md:text-[32px]">
              {monthTitle(current.month.slice(0, 7)).split(" ")[0]}: quando você pode servir?
            </h1>
            <p className="text-sm text-muted-foreground">
              Responda até {shortDate(current.deadline)} · {done} de {rows.length} marcados. Sem resposta, o líder entende que você não pode.
            </p>
          </div>
          {wins.length > 1 && (
            <div role="tablist" aria-label="Agendas abertas" className="flex flex-wrap gap-1 rounded-full bg-accent p-1">
              {wins.map((w) => (
                <Link
                  key={w.id}
                  role="tab"
                  aria-selected={w.id === current.id}
                  href={`?agenda=${w.id}`}
                  scroll={false}
                  className={cn(
                    "flex-1 rounded-full px-4 py-2 text-center text-sm font-medium text-muted-foreground",
                    w.id === current.id && "bg-card text-foreground shadow-xs"
                  )}
                >
                  {w.name}
                  {multiMonth ? ` · ${monthTitle(w.month.slice(0, 7)).slice(0, 3).toLowerCase()}` : ""}
                </Link>
              ))}
            </div>
          )}
          {rows.length ? (
            <AgendaRows ministryId={current.ministry_id} rows={rows} />
          ) : (
            <EmptyState title="Nenhum evento nesta agenda" />
          )}
          <p className="text-xs text-muted-foreground">Cada toque já fica salvo. Você pode mudar até o prazo.</p>
        </section>
      ) : (
        <PageHeader
          title="Disponibilidade"
          description="Nenhuma agenda aberta agora. Quando o líder abrir o mês, você recebe um aviso no WhatsApp e marca aqui."
        />
      )}

      <h2 className="mb-1 text-xl">Quando você está fora</h2>
      <p className="mb-4 text-sm text-muted-foreground">Vale para todos os ministérios. Seus líderes veem isso ao montar a escala.</p>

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

    </>
  );
}
