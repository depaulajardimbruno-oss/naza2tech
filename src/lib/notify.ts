/**
 * Avisos por WhatsApp das jornadas de escala (texto livre, via Evolution).
 *
 *   notifyLeaders(ministryId, text)   líder e vice do ministério (novo pedido, recusa de voluntário)
 *   notifyCalendarTeam(text, extra)   Secretaria (+ quem pediu): resposta do líder a um pedido
 *   notifyTeam(ministryId, text)      equipe inteira (agenda do mês aberta)
 *
 * Usa o cliente admin só para LER telefones (o RLS não deixa um líder ver o telefone
 * da Secretaria, por exemplo). Quem chama já passou pelos `require*()`.
 * Sem WhatsApp configurado (dev local), não faz nada.
 */
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendWhatsApp, whatsappConfigured } from "@/lib/whatsapp";

export const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://naza2tech.vercel.app";

type Person = { id: string; full_name: string; phone: string | null };
export const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? "";

async function sendAll(people: Person[], text: (p: Person) => string) {
  const seen = new Set<string>();
  const results = await Promise.all(
    people
      .filter((p) => p.phone && !seen.has(p.id) && seen.add(p.id))
      .map((p) => sendWhatsApp(p.phone!, text(p)).catch(() => ({ ok: false }))),
  );
  return results.filter((r) => r.ok).length;
}

export async function notifyLeaders(ministryId: string, text: (first: string) => string) {
  if (!whatsappConfigured()) return 0;
  const admin = createAdminClient();
  if (!admin) return 0;
  const { data } = await admin
    .from("ministry_members")
    .select("profile:profiles(id, full_name, phone, active)")
    .eq("ministry_id", ministryId)
    .or("is_leader.eq.true,is_vice_leader.eq.true");
  const people = (data ?? []).map((m) => m.profile).filter((p): p is Person & { active: boolean } => !!p?.active);
  return sendAll(people, (p) => text(firstName(p.full_name)));
}

/** Todas as Secretarias ativas, mais `extraIds` (ex.: quem fez o pedido, se foi o ADM). */
export async function notifyCalendarTeam(text: (first: string) => string, extraIds: (string | null)[] = []) {
  if (!whatsappConfigured()) return 0;
  const admin = createAdminClient();
  if (!admin) return 0;
  const ids = extraIds.filter((x): x is string => !!x);
  let q = admin.from("profiles").select("id, full_name, phone").eq("active", true);
  q = ids.length ? q.or(`role_global.eq.secretaria,id.in.(${ids.join(",")})`) : q.eq("role_global", "secretaria");
  const { data } = await q;
  return sendAll(data ?? [], (p) => text(firstName(p.full_name)));
}

export async function notifyTeam(ministryId: string, text: (first: string) => string) {
  if (!whatsappConfigured()) return 0;
  const admin = createAdminClient();
  if (!admin) return 0;
  const { data } = await admin
    .from("ministry_members")
    .select("profile:profiles(id, full_name, phone, active)")
    .eq("ministry_id", ministryId);
  const people = (data ?? []).map((m) => m.profile).filter((p): p is Person & { active: boolean } => !!p?.active);
  return sendAll(people, (p) => text(firstName(p.full_name)));
}

export { shortWhen } from "@/lib/format";
