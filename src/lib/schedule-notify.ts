/**
 * Convocação por WhatsApp quando a escala é publicada (um aviso por pessoa) e
 * registro em notification_log. Texto igual ao desenho apresentado às lideranças:
 *
 *   *Você foi escalado(a) · Louvor*
 *   Culto · domingo, 10/jan, 10h
 *   Função: Ministro
 *   Chegada: 8h30
 *
 *   Ana, o Marcos conta com você. Responda *SIM* para confirmar ou *NÃO* se não puder.
 *
 * (Evolution não tem botões confiáveis: a resposta é por texto, tratada em /api/whatsapp/webhook.)
 */
import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { sendWhatsAppNotice, whatsappConfigured } from "@/lib/whatsapp";
import { formatDay, hhmm } from "@/lib/format";
import { firstName } from "@/lib/notify";

export const SCHEDULE_NOTIFY_SELECT =
  "id, member:ministry_members(profile:profiles(phone, full_name)), role:ministry_roles(name), event:events(title, event_date, start_time, arrival_time), ministry:ministries(name)";

export type ScheduleNotifyRow = {
  id: string;
  member: { profile: { phone: string | null; full_name: string } | null } | null;
  role: { name: string } | null;
  event: { title: string; event_date: string; start_time: string; arrival_time: string | null } | null;
  ministry: { name: string } | null;
};

/** "10h", "8h30" */
export const hourBR = (t: string) => {
  const [h, m] = hhmm(t).split(":");
  return `${Number(h)}h${m === "00" ? "" : m}`;
};

/** "domingo, 10/jan" */
export function dayShort(date: string) {
  const d = new Date(`${date}T12:00:00`);
  const wd = new Intl.DateTimeFormat("pt-BR", { weekday: "long" }).format(d);
  const mon = new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(d).replace(".", "");
  return `${wd}, ${Number(date.slice(8))}/${mon}`;
}

export async function notifyPublishedRows(
  supabase: Awaited<ReturnType<typeof createClient>>,
  rows: ScheduleNotifyRow[],
  leaderName?: string,
): Promise<number> {
  if (!whatsappConfigured()) return 0;
  let ok = 0;
  for (const r of rows) {
    const phone = r.member?.profile?.phone;
    if (!phone || !r.event) continue;
    const first = firstName(r.member?.profile?.full_name ?? "");
    const ministry = r.ministry?.name ?? "";
    const role = r.role?.name ?? "";
    const when = `${dayShort(r.event.event_date)}, ${hourBR(r.event.start_time)}`;
    const arrival = r.event.arrival_time ? `\nChegada: ${hourBR(r.event.arrival_time)}` : "";
    const who = leaderName ? `${first ? first + ", o" : "O"} ${leaderName} conta com você.` : `${first ? first + ", c" : "C"}ontamos com você.`;
    const sent = await sendWhatsAppNotice(phone, {
      template: "escala_publicada",
      params: [first || "voluntário(a)", r.event.title, formatDay(r.event.event_date), hhmm(r.event.start_time), ministry, role],
      text: `*Você foi escalado(a) · ${ministry}*\n${r.event.title} · ${when}\nFunção: ${role}${arrival}\n\n${who} Responda *SIM* para confirmar ou *NÃO* se não puder.`,
    });
    await supabase
      .from("notification_log")
      .insert({ schedule_id: r.id, kind: "pendente", channel: "whatsapp", ok: sent.ok, error: sent.error ?? null });
    if (sent.ok) ok++;
  }
  return ok;
}
