"use server";
/**
 * Actions de ESCALAS.
 *
 * Fluxo:
 *   1. Líder/vice escala alguém num evento (assignSchedule) -> fica como RASCUNHO (published=false).
 *      Ao escalar, checamos conflito com outros ministérios (RPC check_schedule_conflicts)
 *      e devolvemos um AVISO; a escala é criada mesmo assim (o líder decide).
 *      Idem se a pessoa marcou INDISPONIBILIDADE para o evento (RPC event_unavailability).
 *   2. Líder publica a escala do evento (publishEvent) -> voluntário passa a ver.
 *   3. Voluntário confirma ou recusa com motivo (respondSchedule -> RPC respond_to_schedule).
 *
 * Permissões: RLS de schedules (líder/vice do ministério ou ADM; ministério com escala ativa)
 * e a própria RPC (só o dono da escala responde, e só escala publicada).
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireLeaderOf, requireSession } from "@/lib/auth/session";
import { friendlyError, type ActionState } from "./types";
import { formatDay, hhmm } from "@/lib/format";
import { unavailabilityLabel } from "@/lib/availability";
import { sendWhatsAppNotice, whatsappConfigured } from "@/lib/whatsapp";

export type ScheduleState = ActionState & { warning?: string };

function refresh(ministryId?: string) {
  if (ministryId) {
    revalidatePath(`/lider/${ministryId}/escalas`);
    revalidatePath(`/lider/${ministryId}/pendencias`);
    revalidatePath(`/ministerios/${ministryId}`);
  }
  revalidatePath("/minha-agenda");
  revalidatePath("/agenda");
  revalidatePath("/dashboard");
}

const assignSchema = z.object({
  ministry_id: z.string().uuid(),
  event_id: z.string().uuid(),
  // ministry_members.id, ou "p:<profileId>" quando o ADM escala alguém de fora da equipe
  member_id: z.string().regex(/^(p:)?[0-9a-f-]{36}$/i, "Escolha a pessoa"),
  role_id: z.string().uuid("Escolha a função"),
});

export async function assignSchedule(_p: ScheduleState, fd: FormData): Promise<ScheduleState> {
  const parsed = assignSchema.safeParse({
    ministry_id: fd.get("ministry_id"),
    event_id: fd.get("event_id"),
    member_id: fd.get("member_id"),
    role_id: fd.get("role_id"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const session = await requireLeaderOf(d.ministry_id);
  const supabase = await createClient();

  // ADM escalando alguém que ainda não é da equipe: coloca na equipe primeiro (com essa função como cargo padrão).
  if (d.member_id.startsWith("p:")) {
    if (!session.isAdmin) return { error: "Só o ADM pode escalar alguém de fora da equipe." };
    const { data: mm, error: mErr } = await supabase
      .from("ministry_members")
      .insert({ profile_id: d.member_id.slice(2), ministry_id: d.ministry_id, ministry_role_id: d.role_id })
      .select("id")
      .single();
    if (mErr) return { error: friendlyError(mErr.message) };
    d.member_id = mm.id;
    revalidatePath(`/admin/ministerios/${d.ministry_id}`);
    revalidatePath(`/lider/${d.ministry_id}/membros`);
  }

  const { error } = await supabase.from("schedules").insert({
    ministry_id: d.ministry_id,
    event_id: d.event_id,
    ministry_member_id: d.member_id,
    ministry_role_id: d.role_id,
  });
  if (error) {
    if (error.message.includes("duplicate key")) return { error: "Essa pessoa já está escalada neste evento." };
    if (error.message.includes("row-level security"))
      return { error: "Sem permissão (ou o ministério está com a escala desligada)." };
    return { error: friendlyError(error.message) };
  }

  // Conflito com outros ministérios no mesmo horário: avisa, não bloqueia.
  const { data: conflicts } = await supabase.rpc("check_schedule_conflicts", {
    p_member_id: d.member_id,
    p_event_id: d.event_id,
  });
  // Disponibilidade: a pessoa marcou que não pode neste evento? Avisa, não bloqueia.
  const [{ data: member }, { data: off }] = await Promise.all([
    supabase.from("ministry_members").select("profile_id").eq("id", d.member_id).single(),
    supabase.rpc("event_unavailability", { p_event_ids: [d.event_id] }),
  ]);
  const offReasons = (off ?? []).filter((u) => u.profile_id === member?.profile_id).map(unavailabilityLabel);

  refresh(d.ministry_id);
  const warnings: string[] = [];
  if (offReasons.length)
    warnings.push(`Essa pessoa está indisponível neste evento (${offReasons.join("; ")}). Confirme com ela antes de publicar.`);
  if (conflicts?.length) {
    const list = conflicts
      .map((c) => `${c.ministry_name} — ${c.event_title} (${formatDay(c.starts_at.slice(0, 10))}, ${hhmm(c.starts_at.slice(11))})`)
      .join("; ");
    warnings.push(`Essa pessoa também está escalada em ${list}.`);
  }
  if (warnings.length) return { ok: "Escalado.", warning: `Atenção: ${warnings.join(" ")}` };
  return { ok: "Escalado." };
}

export async function removeSchedule(id: string, ministryId: string): Promise<ActionState> {
  await requireLeaderOf(ministryId);
  const supabase = await createClient();
  const { error } = await supabase.from("schedules").delete().eq("id", id);
  if (error) return { error: friendlyError(error.message) };
  refresh(ministryId);
  return { ok: "Removido da escala." };
}

/** Avisa cada escalado por WhatsApp que foi publicado; registra em notification_log. */
async function notifyPublished(
  supabase: Awaited<ReturnType<typeof createClient>>,
  rows: {
    id: string;
    member: { profile: { phone: string | null; full_name: string } | null } | null;
    role: { name: string } | null;
    event: { title: string; event_date: string; start_time: string } | null;
    ministry: { name: string } | null;
  }[]
) {
  if (!whatsappConfigured()) return;
  for (const r of rows) {
    const phone = r.member?.profile?.phone;
    if (!phone || !r.event) continue;
    const first = (r.member?.profile?.full_name ?? "").split(" ")[0];
    const day = formatDay(r.event.event_date);
    const time = hhmm(r.event.start_time);
    const ministry = r.ministry?.name ?? "";
    const role = r.role?.name ?? "";
    const sent = await sendWhatsAppNotice(phone, {
      template: "escala_publicada",
      params: [first || "voluntário(a)", r.event.title, day, time, ministry, role],
      text: `Oi${first ? " " + first : ""}! Você foi escalado(a) para *${r.event.title}* em ${day} às ${time} (${ministry} · ${role}).\n\nResponda *SIM* para confirmar ou *NAO* se não puder ir.`,
    });
    await supabase
      .from("notification_log")
      .insert({ schedule_id: r.id, kind: "pendente", channel: "whatsapp", ok: sent.ok, error: sent.error ?? null });
  }
}

/** Publica todos os rascunhos do ministério naquele evento. */
export async function publishEvent(ministryId: string, eventId: string): Promise<ActionState> {
  await requireLeaderOf(ministryId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("schedules")
    .update({ published: true })
    .eq("ministry_id", ministryId)
    .eq("event_id", eventId)
    .eq("published", false)
    .select(
      "id, member:ministry_members(profile:profiles(phone, full_name)), role:ministry_roles(name), event:events(title, event_date, start_time), ministry:ministries(name)"
    );
  if (error) return { error: friendlyError(error.message) };
  refresh(ministryId);
  await notifyPublished(supabase, data ?? []);
  return { ok: `Escala publicada (${data?.length ?? 0}). A equipe já pode confirmar.` };
}

const respondSchema = z
  .object({
    schedule_id: z.string().uuid(),
    status: z.enum(["confirmado", "recusado"]),
    reason: z.string().trim().max(300).optional(),
    swap: z.boolean(),
  })
  .refine((v) => v.status === "confirmado" || !!v.reason, { message: "Conte o motivo para o líder." });

export async function respondSchedule(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireSession();
  const parsed = respondSchema.safeParse({
    schedule_id: fd.get("schedule_id"),
    status: fd.get("status"),
    reason: String(fd.get("reason") ?? "") || undefined,
    swap: fd.get("swap") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("respond_to_schedule", {
    p_schedule_id: d.schedule_id,
    p_status: d.status,
    p_reason: d.reason,
    p_swap: d.swap,
  });
  if (error) return { error: friendlyError(error.message) };
  refresh(data?.ministry_id);
  return { ok: d.status === "confirmado" ? "Presença confirmada. Obrigado!" : "Ausência informada ao líder." };
}
