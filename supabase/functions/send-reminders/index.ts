// Lembretes via WhatsApp (de hora em hora):
//   1. Escala: 24h antes do evento, para quem está escalado (pendente ou confirmado).
//   2. Agenda do mês: quem ainda não marcou nada numa agenda aberta cujo prazo
//      vence em até 2 dias (RPC agenda_reminders_due; 1 lembrete por pessoa/agenda,
//      travado por agenda_reminder_log). Só na Evolution (na Meta exigiria template).
// Chamado por pg_cron de hora em hora (ver migration da Fase 3). Protegido por
// CRON_SECRET para não virar um endpoint público que qualquer um pode disparar.
//
// Provedor por WHATSAPP_PROVIDER (secret da função): "evolution" (padrão) manda
// texto livre; "meta" manda o template aprovado `lembrete_escala`. É a mesma
// regra de src/lib/whatsapp.ts, repetida aqui porque Deno não importa de src/.
//
// shortcut: o payload do sendText segue a Evolution API v2 ({ number, text },
// header apikey). Confira contra a versão real da instância ao conectar.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

/** "10h", "8h30" */
const hourBR = (t: string) => {
  const [h, m] = t.slice(0, 5).split(":");
  return `${Number(h)}h${m === "00" ? "" : m}`;
};
/** "domingo, 10/jan" */
function dayShort(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  const wd = new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(d);
  const mon = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" }).format(d).replace(".", "");
  return `${wd}, ${Number(date.slice(8))}/${mon}`;
}

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get("CRON_SECRET");
  const auth = req.headers.get("authorization") ?? "";
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    return new Response("unauthorized", { status: 401 });
  }

  const provider = Deno.env.get("WHATSAPP_PROVIDER") === "meta" ? "meta" : "evolution";
  const evolutionUrl = Deno.env.get("EVOLUTION_API_URL");
  const evolutionKey = Deno.env.get("EVOLUTION_API_KEY");
  const evolutionInstance = Deno.env.get("EVOLUTION_INSTANCE");
  const metaToken = Deno.env.get("META_WA_TOKEN");
  const metaPhoneId = Deno.env.get("META_WA_PHONE_NUMBER_ID");
  const metaVersion = Deno.env.get("META_GRAPH_VERSION") || "v24.0";
  const metaLang = Deno.env.get("META_WA_TEMPLATE_LANG") || "pt_BR";
  const ready = provider === "meta" ? !!metaToken && !!metaPhoneId : !!evolutionUrl && !!evolutionKey && !!evolutionInstance;
  if (!ready) return new Response("WhatsApp não configurado", { status: 200 });

  // Template da Meta: parâmetro não aceita vazio nem quebra de linha.
  const param = (v: string) => ({ type: "text", text: v.replace(/\s+/g, " ").trim() || "-" });
  function send(to: string, text: string, params: string[]) {
    if (provider === "meta") {
      return fetch(`https://graph.facebook.com/${metaVersion}/${metaPhoneId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${metaToken}` },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to,
          type: "template",
          template: { name: "lembrete_escala", language: { code: metaLang }, components: [{ type: "body", parameters: params.map(param) }] },
        }),
      });
    }
    return fetch(`${evolutionUrl}/message/sendText/${evolutionInstance}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: evolutionKey! },
      body: JSON.stringify({ number: to, text }),
    });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Eventos entre 23h e 25h a partir de agora: a janela cobre a margem de
  // uma hora entre execuções do cron, sem lembrar o mesmo evento duas vezes
  // (checado abaixo pelo notification_log, que é a trava definitiva).
  const now = new Date();
  const from = new Date(now.getTime() + 23 * 3600_000);
  const to = new Date(now.getTime() + 25 * 3600_000);
  const fromDate = from.toISOString().slice(0, 10);
  const toDate = to.toISOString().slice(0, 10);

  const { data: schedules, error } = await supabase
    .from("schedules")
    .select(
      "id, member:ministry_members(profile:profiles(phone, full_name)), role:ministry_roles(name), event:events(title, event_date, start_time, arrival_time, notes), ministry:ministries(name)"
    )
    .eq("published", true)
    .in("status", ["pendente", "confirmado"])
    .gte("event.event_date", fromDate)
    .lte("event.event_date", toDate);

  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

  const { data: already } = await supabase.from("notification_log").select("schedule_id").eq("kind", "24h");
  const sentIds = new Set((already ?? []).map((r) => r.schedule_id));

  let sent = 0;
  for (const s of schedules ?? []) {
    if (sentIds.has(s.id) || !s.event) continue;
    // Horário de Brasília (sem horário de verão desde 2019).
    const starts = new Date(`${s.event.event_date}T${s.event.start_time}-03:00`);
    const hoursUntil = (starts.getTime() - now.getTime()) / 3600_000;
    if (hoursUntil < 23 || hoursUntil > 25) continue; // o range do .lte/.gte acima é por dia, não por hora

    const phone = s.member?.profile?.phone;
    if (!phone) continue;
    let digits = phone.replace(/\D/g, "");
    if (digits.length > 11 && digits.startsWith("55")) digits = digits.slice(2);
    if (digits.length < 10) continue;
    const first = (s.member?.profile?.full_name ?? "").split(" ")[0];
    const time = s.event.start_time.slice(0, 5);
    const ministry = s.ministry?.name ?? "";
    const role = s.role?.name ?? "";
    const arrival = s.event.arrival_time ? `Chegada: ${hourBR(s.event.arrival_time)} · ` : "";
    const text =
      `*Lembrete · amanhã você serve*\nOi${first ? ", " + first : ""}! Amanhã é seu dia no ${ministry}.\n` +
      `${s.event.title} · ${dayShort(s.event.event_date)}\n${arrival}início às ${hourBR(s.event.start_time)}\nFunção: ${role}` +
      (s.event.notes ? `\n${s.event.notes}` : "") +
      `\n\nSe tiver um imprevisto e não puder ir, responda *IMPREVISTO* que avisamos o líder na hora.`;

    let ok = false;
    let err: string | null = null;
    try {
      const r = await send(`55${digits}`, text, [first || "voluntário(a)", s.event.title, time, ministry, role]);
      ok = r.ok;
      if (!ok) err = `HTTP ${r.status}: ${(await r.text().catch(() => "")).slice(0, 300)}`;
    } catch (e) {
      err = e instanceof Error ? e.message : "erro desconhecido";
    }

    await supabase.from("notification_log").insert({ schedule_id: s.id, kind: "24h", channel: "whatsapp", ok, error: err });
    if (ok) sent++;
  }

  // ---------- 2) Agenda do mês: prazo chegando ----------
  let agendaSent = 0;
  if (provider === "evolution") {
    const appUrl = Deno.env.get("APP_URL") || "https://naza2tech.vercel.app";
    const { data: due } = await supabase.rpc("agenda_reminders_due");
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
    for (const a of due ?? []) {
      let digits = String(a.phone).replace(/\D/g, "");
      if (digits.length > 11 && digits.startsWith("55")) digits = digits.slice(2);
      if (digits.length < 10) continue;
      const first = String(a.full_name ?? "").split(" ")[0];
      const days = Math.round((Date.parse(a.deadline) - Date.parse(today)) / 86_400_000);
      const when = days <= 0 ? "Hoje fecha" : days === 1 ? "Amanhã fecha" : `Faltam ${days} dias para fechar`;
      const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(new Date(`${a.month}T12:00:00Z`));
      const text =
        `${first ? first + ", " : ""}${when.charAt(0).toLowerCase() + when.slice(1)} a agenda de ${monthName} do ${a.ministry_name} e você ainda não marcou. ` +
        `Sem resposta, entendemos que você não está disponível.\n${appUrl}/disponibilidade`;
      let ok = false;
      let err: string | null = null;
      try {
        const r = await send(`55${digits}`, text, []);
        ok = r.ok;
        if (!ok) err = `HTTP ${r.status}: ${(await r.text().catch(() => "")).slice(0, 300)}`;
      } catch (e) {
        err = e instanceof Error ? e.message : "erro desconhecido";
      }
      await supabase.from("agenda_reminder_log").insert({ window_id: a.window_id, profile_id: a.profile_id, ok, error: err });
      if (ok) agendaSent++;
    }
  }

  return new Response(JSON.stringify({ checked: schedules?.length ?? 0, sent, agendaSent }), {
    headers: { "Content-Type": "application/json" },
  });
});
