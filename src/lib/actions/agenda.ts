"use server";
/**
 * AGENDA DO MÊS e ESCALA SUGERIDA.
 *
 * Líder / vice (ou ADM):
 *   openAgenda        abre o mês para a equipe marcar "Posso / Não posso" até um prazo (avisa no WhatsApp)
 *   closeAgenda       fecha antes do prazo
 *   suggestSchedule   monta rascunhos usando SÓ quem marcou Posso, sem conflito, dividindo a carga
 *   publishMonth      publica todos os rascunhos do mês e convoca cada pessoa no WhatsApp
 * Voluntário:
 *   setAvailability   marca Posso / Não posso num evento de um ministério em que serve
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireLeaderOf, requireSession } from "@/lib/auth/session";
import { friendlyError, type ActionState } from "./types";
import { monthTitle, todayBR } from "@/lib/format";
import { APP_URL, firstName, notifyTeam } from "@/lib/notify";
import { notifyPublishedRows, SCHEDULE_NOTIFY_SELECT } from "@/lib/schedule-notify";

const ym = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido");
const dateRe = /^\d{4}-\d{2}-\d{2}$/;

/** "2027-01" -> ["2027-01-01", "2027-01-31"] */
function monthRange(m: string): [string, string] {
  const [y, mo] = m.split("-").map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return [`${m}-01`, `${m}-${String(last).padStart(2, "0")}`];
}

function refreshLeader(ministryId: string) {
  revalidatePath(`/lider/${ministryId}`, "layout");
  revalidatePath("/disponibilidade");
  revalidatePath("/minha-agenda");
  revalidatePath("/", "layout");
}

// ---------- AGENDA ----------
export async function openAgenda(_p: ActionState, fd: FormData): Promise<ActionState> {
  const ministryId = String(fd.get("ministry_id") ?? "");
  const month = ym.safeParse(fd.get("month"));
  const deadline = String(fd.get("deadline") ?? "");
  if (!month.success) return { error: month.error.issues[0].message };
  if (!dateRe.test(deadline)) return { error: "Escolha o prazo." };
  if (deadline < todayBR()) return { error: "O prazo já passou." };
  const session = await requireLeaderOf(ministryId);

  const supabase = await createClient();
  const [from, to] = monthRange(month.data);
  const { data: events } = await supabase.rpc("ministry_events", { p_ministry: ministryId, p_from: from, p_to: to });
  if (!events?.length) return { error: "Nenhum evento do ministério neste mês. Aprove os pedidos da Secretaria primeiro." };

  const { error } = await supabase
    .from("agenda_windows")
    .upsert(
      { ministry_id: ministryId, month: from, deadline, closed_at: null, opened_at: new Date().toISOString() },
      { onConflict: "ministry_id,month" },
    );
  if (error) return { error: friendlyError(error.message) };

  const { data: mi } = await supabase.from("ministries").select("name").eq("id", ministryId).single();
  const monthName = monthTitle(month.data).split(" ")[0].toLowerCase();
  const until = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "short", timeZone: "UTC" })
    .format(new Date(`${deadline}T12:00:00Z`))
    .replace(".", "")
    .replace(" de ", "/");
  const leader = firstName(session.profile.full_name);
  const sent = await notifyTeam(
    ministryId,
    (first) =>
      `*Agenda de ${monthName} aberta · ${mi?.name ?? "ministério"}*\nOi${first ? ", " + first : ""}! ${leader ? `${leader} abriu` : "Abrimos"} a agenda de ${monthName} do ${mi?.name ?? "ministério"}. São ${events.length} data(s).\nMarque em quais você pode servir até ${until}. Leva menos de 1 minuto:\n${APP_URL}/disponibilidade`,
  );
  refreshLeader(ministryId);
  return {
    ok: sent
      ? `Agenda aberta. Avisamos ${sent} pessoa(s) no WhatsApp.`
      : "Agenda aberta. A equipe já pode marcar a disponibilidade.",
  };
}

export async function closeAgenda(ministryId: string, windowId: string): Promise<ActionState> {
  await requireLeaderOf(ministryId);
  const supabase = await createClient();
  const { error } = await supabase
    .from("agenda_windows")
    .update({ closed_at: new Date().toISOString() })
    .eq("id", windowId)
    .eq("ministry_id", ministryId);
  if (error) return { error: friendlyError(error.message) };
  refreshLeader(ministryId);
  return { ok: "Agenda fechada. Ninguém mais consegue mudar a disponibilidade deste mês." };
}

// ---------- ESCALA SUGERIDA ----------
export async function suggestSchedule(ministryId: string, month: string): Promise<ActionState> {
  if (!ym.safeParse(month).success) return { error: "Mês inválido." };
  await requireLeaderOf(ministryId);
  const supabase = await createClient();
  const today = todayBR();
  const [from, to] = monthRange(month);

  const { data: evs } = await supabase.rpc("ministry_events", {
    p_ministry: ministryId,
    p_from: from < today ? today : from,
    p_to: to,
  });
  const events = evs ?? [];
  if (!events.length) return { error: "Nenhum evento futuro neste mês." };
  const eventIds = events.map((e) => e.id);

  const [{ data: members }, { data: memberRoles }, { data: roles }, { data: answers }, { data: requests }, { data: existing }, { data: off }] =
    await Promise.all([
      supabase
        .from("ministry_members")
        .select("id, profile_id, ministry_role_id, profile:profiles(full_name, active)")
        .eq("ministry_id", ministryId),
      supabase.from("ministry_member_roles").select("ministry_member_id, ministry_role_id, member:ministry_members!inner(ministry_id)").eq("member.ministry_id", ministryId),
      supabase.from("ministry_roles").select("id, name").eq("ministry_id", ministryId),
      supabase.from("availability_responses").select("profile_id, event_id, available").eq("ministry_id", ministryId).in("event_id", eventIds),
      supabase
        .from("support_requests")
        .select("event_id, roles:support_request_roles(ministry_role_id, quantity, offered)")
        .eq("ministry_id", ministryId)
        .eq("status", "aprovado")
        .in("event_id", eventIds),
      supabase
        .from("schedules")
        .select("event_id, ministry_member_id, ministry_role_id, status")
        .eq("ministry_id", ministryId)
        .in("event_id", eventIds),
      supabase.rpc("event_unavailability", { p_event_ids: eventIds }),
    ]);

  const active = (members ?? []).filter((m) => m.profile?.active !== false);
  // Funções de cada membro: cargo padrão + funções extras.
  const rolesOf = new Map<string, Set<string>>();
  for (const m of active) rolesOf.set(m.id, new Set(m.ministry_role_id ? [m.ministry_role_id] : []));
  for (const r of memberRoles ?? []) rolesOf.get(r.ministry_member_id)?.add(r.ministry_role_id);

  const yes = new Set((answers ?? []).filter((a) => a.available).map((a) => `${a.event_id}|${a.profile_id}`));
  const blocked = new Set((off ?? []).map((u) => `${u.event_id}|${u.profile_id}`));
  const need = new Map<string, Map<string, number>>();
  for (const r of requests ?? [])
    need.set(r.event_id, new Map(r.roles.map((x) => [x.ministry_role_id, x.offered ?? x.quantity])));

  // Carga no mês (escalas que não foram recusadas) para dividir entre a equipe.
  const load = new Map<string, number>();
  const inEvent = new Map<string, Set<string>>();
  const filled = new Map<string, number>(); // event|role -> já escalados
  for (const s of existing ?? []) {
    if (s.status === "recusado") continue;
    load.set(s.ministry_member_id, (load.get(s.ministry_member_id) ?? 0) + 1);
    (inEvent.get(s.event_id) ?? inEvent.set(s.event_id, new Set()).get(s.event_id)!).add(s.ministry_member_id);
    const k = `${s.event_id}|${s.ministry_role_id}`;
    filled.set(k, (filled.get(k) ?? 0) + 1);
  }

  const inserts: { ministry_id: string; event_id: string; ministry_member_id: string; ministry_role_id: string }[] = [];
  let gaps = 0;
  let routine = 0;
  for (const e of events) {
    // Sem pedido da Secretaria (culto de rotina / evento do ministério): 1 pessoa por função.
    let needed = need.get(e.id);
    const requested = !!needed;
    if (!needed) {
      routine++;
      needed = new Map((roles ?? []).map((r) => [r.id, 1]));
    }
    const { data: busy } = await supabase.rpc("busy_profiles", { p_event_id: e.id, p_ministry: ministryId });
    const busySet = new Set((busy ?? []).map((b) => b.profile_id));
    const here = inEvent.get(e.id) ?? new Set<string>();

    for (const [roleId, qty] of needed) {
      let missing = qty - (filled.get(`${e.id}|${roleId}`) ?? 0);
      if (missing <= 0) continue;
      const candidates = active
        .filter(
          (m) =>
            rolesOf.get(m.id)?.has(roleId) &&
            !here.has(m.id) &&
            yes.has(`${e.id}|${m.profile_id}`) &&
            !blocked.has(`${e.id}|${m.profile_id}`) &&
            !busySet.has(m.profile_id),
        )
        .sort(
          (a, b) =>
            (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0) ||
            (a.profile?.full_name ?? "").localeCompare(b.profile?.full_name ?? "", "pt-BR"),
        );
      for (const c of candidates) {
        if (missing <= 0) break;
        inserts.push({ ministry_id: ministryId, event_id: e.id, ministry_member_id: c.id, ministry_role_id: roleId });
        here.add(c.id);
        busySet.add(c.profile_id);
        load.set(c.id, (load.get(c.id) ?? 0) + 1);
        missing--;
      }
      if (requested) gaps += Math.max(0, missing); // rotina: só preenche o que der, sem cobrar vaga
    }
    inEvent.set(e.id, here);
  }

  if (inserts.length) {
    const { error } = await supabase.from("schedules").insert(inserts);
    if (error) return { error: friendlyError(error.message) };
  }
  refreshLeader(ministryId);
  const parts = [
    inserts.length
      ? `${inserts.length} pessoa(s) sugerida(s) como rascunho.`
      : "Ninguém novo para sugerir (todos já escalados ou sem quem marcou Posso).",
  ];
  if (gaps) parts.push(`${gaps} vaga(s) pedidas pela Secretaria ficaram sem ninguém disponível: escale à mão.`);
  if (routine) parts.push(`Nos cultos de rotina, sugerimos até 1 pessoa por função entre quem marcou Posso.`);
  return { ok: parts.join(" ") };
}

export async function publishMonth(ministryId: string, month: string): Promise<ActionState> {
  if (!ym.safeParse(month).success) return { error: "Mês inválido." };
  const session = await requireLeaderOf(ministryId);
  const supabase = await createClient();
  const [from, to] = monthRange(month);
  const { data: evs } = await supabase.rpc("ministry_events", { p_ministry: ministryId, p_from: from, p_to: to });
  const ids = (evs ?? []).map((e) => e.id);
  if (!ids.length) return { error: "Nenhum evento neste mês." };
  const { data, error } = await supabase
    .from("schedules")
    .update({ published: true })
    .eq("ministry_id", ministryId)
    .eq("published", false)
    .in("event_id", ids)
    .select(SCHEDULE_NOTIFY_SELECT);
  if (error) return { error: friendlyError(error.message) };
  refreshLeader(ministryId);
  if (!data?.length) return { ok: "Não há rascunhos para publicar." };
  const sent = await notifyPublishedRows(supabase, data, firstName(session.profile.full_name));
  return {
    ok: sent
      ? `Escala publicada (${data.length}). ${sent} convocação(ões) no WhatsApp: a equipe responde SIM ou NÃO.`
      : `Escala publicada (${data.length}). A equipe confirma pelo app.`,
  };
}

// ---------- VOLUNTÁRIO ----------
export async function setAvailability(ministryId: string, eventId: string, available: boolean | null): Promise<ActionState> {
  const s = await requireSession();
  if (!z.string().uuid().safeParse(ministryId).success || !z.string().uuid().safeParse(eventId).success)
    return { error: "Evento inválido." };
  const supabase = await createClient();

  // Só enquanto a agenda do mês estiver aberta.
  const { data: ev } = await supabase.from("events").select("event_date").eq("id", eventId).single();
  if (!ev) return { error: "Evento não encontrado." };
  const { data: win } = await supabase
    .from("agenda_windows")
    .select("deadline, closed_at")
    .eq("ministry_id", ministryId)
    .eq("month", `${ev.event_date.slice(0, 7)}-01`)
    .maybeSingle();
  if (!win || win.closed_at || win.deadline < todayBR()) return { error: "A agenda deste mês já fechou. Fale com o líder." };

  const { error } =
    available === null
      ? await supabase
          .from("availability_responses")
          .delete()
          .eq("profile_id", s.userId)
          .eq("ministry_id", ministryId)
          .eq("event_id", eventId)
      : await supabase
          .from("availability_responses")
          .upsert(
            { profile_id: s.userId, ministry_id: ministryId, event_id: eventId, available },
            { onConflict: "profile_id,ministry_id,event_id" },
          );
  if (error) return { error: friendlyError(error.message) };
  revalidatePath("/disponibilidade");
  revalidatePath(`/lider/${ministryId}`, "layout");
  return {};
}
