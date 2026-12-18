"use server";
/**
 * Actions dos PEDIDOS DE APOIO (Secretaria <-> líder do ministério).
 *
 * Secretaria / ADM:
 *   createChurchEvent   cria o evento geral e pede apoio a um ou mais ministérios (quantas pessoas por função)
 *   requestSupport      pede apoio a mais um ministério num evento que já existe
 *   acceptAdjustment    aceita o "consigo mandar menos" do líder (quantidade = oferta) -> aprovado
 *   resendRequest       muda as quantidades e devolve o pedido ao líder (pendente)
 *   dismissRequest      segue sem esse apoio (some da lista de atenção)
 *   deleteRequest       apaga um pedido
 * Líder / vice (ou ADM):
 *   respondSupport      aprova, pede ajuste ou recusa (RPC respond_support_request)
 *
 * Cada mudança relevante avisa a outra ponta por WhatsApp (lib/notify).
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireCalendarManager, requireLeaderOf } from "@/lib/auth/session";
import { friendlyError, type ActionState } from "./types";
import { APP_URL, notifyCalendarTeam, notifyLeaders, shortWhen } from "@/lib/notify";

const time = z.string().regex(/^\d{2}:\d{2}$/, "Horário inválido");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");

const rolesSchema = z
  .array(z.object({ role_id: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(50) }))
  .min(1, "Diga quantas pessoas de cada função");

const requestSchema = z.object({
  ministry_id: z.string().uuid(),
  note: z.string().trim().max(500).optional(),
  roles: rolesSchema,
});

const churchEventSchema = z.object({
  title: z.string().trim().min(2, "Título muito curto").max(120),
  event_date: date,
  start_time: time,
  end_time: time.optional().or(z.literal("")),
  arrival_time: time.optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  respond_by: date.optional().or(z.literal("")),
  requests: z.array(requestSchema),
});

function refresh() {
  revalidatePath("/secretaria", "layout");
  revalidatePath("/lider", "layout");
  revalidatePath("/agenda");
  revalidatePath("/", "layout"); // selos do menu
}

type Supa = Awaited<ReturnType<typeof createClient>>;

async function insertRequest(
  supabase: Supa,
  eventId: string,
  r: z.infer<typeof requestSchema>,
  respondBy: string | null,
): Promise<string | null> {
  const { data, error } = await supabase
    .from("support_requests")
    .insert({ event_id: eventId, ministry_id: r.ministry_id, note: r.note || null, respond_by: respondBy })
    .select("id")
    .single();
  if (error) return error.message.includes("duplicate key") ? "Esse ministério já tem pedido neste evento." : friendlyError(error.message);
  const { error: rErr } = await supabase
    .from("support_request_roles")
    .insert(r.roles.map((x) => ({ request_id: data.id, ministry_role_id: x.role_id, quantity: x.quantity })));
  if (rErr) {
    await supabase.from("support_requests").delete().eq("id", data.id);
    return friendlyError(rErr.message);
  }
  return null;
}

async function tellLeaders(
  ministryId: string,
  ev: { title: string; event_date: string; start_time: string },
  roles: { name: string; quantity: number }[],
  respondBy: string | null,
) {
  const list = roles.map((r) => `${r.quantity} ${r.name}`).join(", ");
  const until = respondBy ? `\nResponda até ${respondBy.slice(8)}/${respondBy.slice(5, 7)}.` : "";
  await notifyLeaders(
    ministryId,
    (first) =>
      `Oi${first ? " " + first : ""}! A Secretaria pediu apoio do seu ministério:\n*${ev.title}* · ${shortWhen(ev.event_date, ev.start_time)}\nPrecisa de: ${list}.${until}\n\nAprove, ajuste ou recuse em ${APP_URL}/lider/${ministryId}/pedidos`,
  );
}

/** Nomes das funções, para os textos. */
async function roleNames(supabase: Supa, ids: string[]) {
  const { data } = await supabase.from("ministry_roles").select("id, name").in("id", ids);
  return new Map((data ?? []).map((r) => [r.id, r.name]));
}

export async function createChurchEvent(_p: ActionState, fd: FormData): Promise<ActionState & { eventId?: string }> {
  await requireCalendarManager();
  let requests: unknown = [];
  try {
    requests = JSON.parse(String(fd.get("requests") ?? "[]"));
  } catch {
    return { error: "Pedidos inválidos." };
  }
  const parsed = churchEventSchema.safeParse({
    title: fd.get("title"),
    event_date: fd.get("event_date"),
    start_time: fd.get("start_time"),
    end_time: fd.get("end_time") ?? "",
    arrival_time: fd.get("arrival_time") ?? "",
    notes: fd.get("notes") ?? "",
    respond_by: fd.get("respond_by") ?? "",
    requests,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  if (d.end_time && d.end_time <= d.start_time) return { error: "O fim deve ser depois do início." };
  if (d.arrival_time && d.arrival_time > d.start_time) return { error: "A chegada da equipe deve ser antes do início." };
  if (d.respond_by && d.respond_by > d.event_date) return { error: "O prazo de resposta deve ser antes do evento." };

  const supabase = await createClient();
  const { data: ev, error } = await supabase
    .from("events")
    .insert({
      title: d.title,
      event_date: d.event_date,
      start_time: d.start_time,
      end_time: d.end_time || null,
      arrival_time: d.arrival_time || null,
      notes: d.notes || null,
      ministry_id: null,
    })
    .select("id, title, event_date, start_time")
    .single();
  if (error) return { error: friendlyError(error.message) };

  const names = await roleNames(
    supabase,
    d.requests.flatMap((r) => r.roles.map((x) => x.role_id)),
  );
  const failures: string[] = [];
  for (const r of d.requests) {
    const err = await insertRequest(supabase, ev.id, r, d.respond_by || null);
    if (err) failures.push(err);
    else
      await tellLeaders(
        r.ministry_id,
        ev,
        r.roles.map((x) => ({ name: names.get(x.role_id) ?? "pessoa", quantity: x.quantity })),
        d.respond_by || null,
      );
  }
  refresh();
  if (failures.length) return { error: `Evento criado, mas ${failures.length} pedido(s) falharam: ${failures[0]}`, eventId: ev.id };
  return {
    ok: d.requests.length
      ? `Evento criado e ${d.requests.length} pedido(s) de apoio enviados aos líderes.`
      : "Evento criado.",
    eventId: ev.id,
  };
}

export async function requestSupport(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireCalendarManager();
  const eventId = z.string().uuid().safeParse(fd.get("event_id"));
  if (!eventId.success) return { error: "Evento inválido." };
  let roles: unknown = [];
  try {
    roles = JSON.parse(String(fd.get("roles") ?? "[]"));
  } catch {
    return { error: "Funções inválidas." };
  }
  const parsed = requestSchema.safeParse({
    ministry_id: fd.get("ministry_id"),
    note: String(fd.get("note") ?? "") || undefined,
    roles,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const respondBy = String(fd.get("respond_by") ?? "") || null;

  const supabase = await createClient();
  const { data: ev } = await supabase.from("events").select("title, event_date, start_time").eq("id", eventId.data).single();
  if (!ev) return { error: "Evento não encontrado." };
  const err = await insertRequest(supabase, eventId.data, parsed.data, respondBy);
  if (err) return { error: err };
  const names = await roleNames(supabase, parsed.data.roles.map((r) => r.role_id));
  await tellLeaders(
    parsed.data.ministry_id,
    ev,
    parsed.data.roles.map((x) => ({ name: names.get(x.role_id) ?? "pessoa", quantity: x.quantity })),
    respondBy,
  );
  refresh();
  return { ok: "Pedido enviado ao líder." };
}

/** Aceita o ajuste: cada função passa a pedir o que o líder ofereceu (0 = sai do pedido). */
export async function acceptAdjustment(requestId: string): Promise<ActionState> {
  await requireCalendarManager();
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("support_requests")
    .select("id, status, roles:support_request_roles(ministry_role_id, quantity, offered)")
    .eq("id", requestId)
    .single();
  if (!r) return { error: "Pedido não encontrado." };
  if (r.status !== "ajuste") return { error: "Esse pedido não está em ajuste." };
  for (const x of r.roles) {
    const n = x.offered ?? x.quantity;
    const q =
      n > 0
        ? supabase
            .from("support_request_roles")
            .update({ quantity: n })
            .eq("request_id", requestId)
            .eq("ministry_role_id", x.ministry_role_id)
        : supabase.from("support_request_roles").delete().eq("request_id", requestId).eq("ministry_role_id", x.ministry_role_id);
    const { error } = await q;
    if (error) return { error: friendlyError(error.message) };
  }
  const { error } = await supabase.from("support_requests").update({ status: "aprovado" }).eq("id", requestId);
  if (error) return { error: friendlyError(error.message) };
  refresh();
  return { ok: "Ajuste aceito. O ministério já conta com esse evento." };
}

/** Edita as quantidades e devolve ao líder para nova resposta. */
export async function resendRequest(_p: ActionState, fd: FormData): Promise<ActionState> {
  await requireCalendarManager();
  const requestId = String(fd.get("request_id") ?? "");
  let roles: unknown = [];
  try {
    roles = JSON.parse(String(fd.get("roles") ?? "[]"));
  } catch {
    return { error: "Funções inválidas." };
  }
  const parsedRoles = rolesSchema.safeParse(roles);
  if (!parsedRoles.success) return { error: parsedRoles.error.issues[0].message };
  const note = String(fd.get("note") ?? "").trim().slice(0, 500) || null;

  const supabase = await createClient();
  const { data: r } = await supabase
    .from("support_requests")
    .select("id, ministry_id, respond_by, event:events(title, event_date, start_time)")
    .eq("id", requestId)
    .single();
  if (!r?.event) return { error: "Pedido não encontrado." };

  const { error: dErr } = await supabase.from("support_request_roles").delete().eq("request_id", requestId);
  if (dErr) return { error: friendlyError(dErr.message) };
  const { error: iErr } = await supabase
    .from("support_request_roles")
    .insert(parsedRoles.data.map((x) => ({ request_id: requestId, ministry_role_id: x.role_id, quantity: x.quantity })));
  if (iErr) return { error: friendlyError(iErr.message) };
  const { error } = await supabase
    .from("support_requests")
    .update({
      status: "pendente",
      note,
      response_note: null,
      responded_at: null,
      responded_by: null,
      dismissed_at: null,
    })
    .eq("id", requestId);
  if (error) return { error: friendlyError(error.message) };

  const names = await roleNames(supabase, parsedRoles.data.map((x) => x.role_id));
  await tellLeaders(
    r.ministry_id,
    r.event,
    parsedRoles.data.map((x) => ({ name: names.get(x.role_id) ?? "pessoa", quantity: x.quantity })),
    r.respond_by,
  );
  refresh();
  return { ok: "Pedido reenviado ao líder." };
}

export async function dismissRequest(requestId: string): Promise<ActionState> {
  await requireCalendarManager();
  const supabase = await createClient();
  const { error } = await supabase.from("support_requests").update({ dismissed_at: new Date().toISOString() }).eq("id", requestId);
  if (error) return { error: friendlyError(error.message) };
  refresh();
  return { ok: "Ok, o evento segue sem esse apoio." };
}

export async function deleteRequest(requestId: string): Promise<ActionState> {
  await requireCalendarManager();
  const supabase = await createClient();
  const { error } = await supabase.from("support_requests").delete().eq("id", requestId);
  if (error) return { error: friendlyError(error.message) };
  refresh();
  return { ok: "Pedido removido." };
}

// ---------- LÍDER ----------
const respondSchema = z
  .object({
    request_id: z.string().uuid(),
    ministry_id: z.string().uuid(),
    status: z.enum(["aprovado", "ajuste", "recusado"]),
    note: z.string().trim().max(500).optional(),
    offers: z.array(z.object({ role_id: z.string().uuid(), offered: z.coerce.number().int().min(0).max(50) })),
  })
  .refine((v) => v.status === "aprovado" || !!v.note, { message: "Explique o motivo para a Secretaria." });

export async function respondSupport(_p: ActionState, fd: FormData): Promise<ActionState> {
  let offers: unknown = [];
  try {
    offers = JSON.parse(String(fd.get("offers") ?? "[]"));
  } catch {
    return { error: "Quantidades inválidas." };
  }
  const parsed = respondSchema.safeParse({
    request_id: fd.get("request_id"),
    ministry_id: fd.get("ministry_id"),
    status: fd.get("status"),
    note: String(fd.get("note") ?? "") || undefined,
    offers,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const session = await requireLeaderOf(d.ministry_id);

  const supabase = await createClient();
  const { data: r, error } = await supabase.rpc("respond_support_request", {
    p_request_id: d.request_id,
    p_status: d.status,
    p_note: d.note,
    p_offers: d.offers,
  });
  if (error) return { error: friendlyError(error.message) };

  // Avisa a Secretaria (e quem pediu) quando precisa de atenção.
  if (d.status !== "aprovado") {
    const [{ data: ev }, { data: mi }] = await Promise.all([
      supabase.from("events").select("title, event_date, start_time").eq("id", r.event_id).single(),
      supabase.from("ministries").select("name").eq("id", d.ministry_id).single(),
    ]);
    if (ev) {
      const what = d.status === "ajuste" ? "consegue ajudar com menos gente" : "não consegue apoiar";
      const who = session.profile.full_name.split(" ")[0];
      await notifyCalendarTeam(
        (first) =>
          `Oi${first ? " " + first : ""}! ${mi?.name ?? "O ministério"} ${what} em *${ev.title}* (${shortWhen(ev.event_date, ev.start_time)}).\nMotivo (${who}): ${d.note}\n\nVeja em ${APP_URL}/secretaria/solicitacoes`,
        [r.requested_by],
      );
    }
  }
  refresh();
  return {
    ok:
      d.status === "aprovado"
        ? "Pedido aprovado. O evento entra na agenda do mês do ministério."
        : d.status === "ajuste"
          ? "Ajuste enviado à Secretaria."
          : "Recusa enviada à Secretaria.",
  };
}
