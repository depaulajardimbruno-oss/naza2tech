/**
 * Recebe as respostas de WhatsApp e confirma/recusa a escala correspondente,
 * chamando a mesma regra que o botão do site usa (respond_to_schedule_as —
 * variante de respond_to_schedule para quando não há sessão de usuário, só o
 * telefone de quem mandou a mensagem).
 *
 * Aceita os DOIS provedores na mesma URL, independente de qual está ativo
 * (assim dá para migrar Evolution -> Meta sem perder respostas em trânsito):
 *   - Evolution API: POST com ?token=EVOLUTION_WEBHOOK_SECRET (messages.upsert).
 *   - Meta Cloud API: GET de verificação (hub.verify_token = META_WA_VERIFY_TOKEN)
 *     e POST assinado (X-Hub-Signature-256 com META_WA_APP_SECRET).
 * A resposta do bot sai pelo mesmo provedor por onde a mensagem chegou.
 *
 * Sem sessão: autenticação é o token/assinatura acima, por isso usa o cliente
 * admin direto, fora do padrão "requireAdmin() antes" de lib/supabase/admin.ts.
 *
 * shortcut: o formato da Evolution (messages.upsert) é o documentado para a
 * v2. Confira contra a versão real da instância ao conectar.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendWhatsApp, type WhatsAppProvider } from "@/lib/whatsapp";
import { phoneDigits, samePhone } from "@/lib/phone";

// "confirmar" e "nao posso" também são os textos dos botões do template da Meta.
const CONFIRM_WORDS = ["sim", "confirmo", "confirmar", "vou", "ok", "certo", "pode confirmar"];
const DECLINE_WORDS = ["nao", "não", "nao posso", "não posso", "nao vou", "não vou", "cancelar"];

type Incoming = { from: string; text: string };

function normalize(text: string) {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** Verificação do webhook pela Meta (feita uma vez, ao cadastrar a URL no painel). */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const expected = process.env.META_WA_VERIFY_TOKEN;
  if (expected && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === expected) {
    return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("forbidden", { status: 403 });
}

function validMetaSignature(raw: string, header: string | null) {
  const secret = process.env.META_WA_APP_SECRET;
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const got = Buffer.from(header.slice(7));
  return expected.length === got.length && timingSafeEqual(expected, got);
}

/* eslint-disable @typescript-eslint/no-explicit-any -- payloads externos, lidos campo a campo */
function parseMeta(body: any): Incoming[] {
  const out: Incoming[] = [];
  for (const entry of body?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      for (const m of change?.value?.messages ?? []) {
        const text =
          m.type === "text"
            ? m.text?.body
            : m.type === "button"
              ? m.button?.text // botão de resposta rápida do template
              : m.type === "interactive"
                ? (m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title)
                : undefined;
        if (m.from && text) out.push({ from: String(m.from), text: String(text) });
      }
    }
  }
  return out; // statuses (entregue/lida) não têm `messages` e são ignorados
}

function parseEvolution(body: any): Incoming[] {
  const data = body?.data;
  if (!data || data.key?.fromMe) return []; // ignora eco do próprio bot
  const remoteJid: string | undefined = data.key?.remoteJid;
  const text: string | undefined = data.message?.conversation ?? data.message?.extendedTextMessage?.text;
  if (!remoteJid || !text || remoteJid.endsWith("@g.us")) return []; // ignora grupos
  return [{ from: remoteJid, text }];
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("x-hub-signature-256");

  let provider: WhatsAppProvider;
  if (signature) {
    if (!validMetaSignature(raw, signature)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    provider = "meta";
  } else {
    const secret = process.env.EVOLUTION_WEBHOOK_SECRET;
    if (!secret || new URL(req.url).searchParams.get("token") !== secret) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    provider = "evolution";
  }

  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }

  const messages = provider === "meta" ? parseMeta(body) : parseEvolution(body);
  for (const m of messages) await handleReply(m, provider);
  return NextResponse.json({ ok: true }); // a Meta reenvia se não receber 200
}

async function handleReply({ from, text }: Incoming, provider: WhatsAppProvider) {
  const reply = (msg: string) => sendWhatsApp(from, msg, provider);
  const digits = phoneDigits(from.split("@")[0]);
  const admin = createAdminClient();
  if (!admin || digits.length < 10) return;

  // Telefone é gravado formatado "(19) 99999-9999" e não tem índice normalizado;
  // como a equipe é pequena, filtra pelos 4 últimos dígitos (contíguos depois do
  // hífen) e confere em código (samePhone tolera o 9º dígito).
  const { data: candidates } = await admin.from("profiles").select("id, phone").ilike("phone", `%${digits.slice(-4)}`);
  const profile = candidates?.find((p) => samePhone(p.phone ?? "", digits));
  if (!profile) return;

  const normalized = normalize(text);
  const isConfirm = CONFIRM_WORDS.includes(normalized);
  const isDecline = DECLINE_WORDS.includes(normalized);
  if (!isConfirm && !isDecline) {
    await reply("Não entendi — responda *SIM* para confirmar ou *NAO* se não puder ir.");
    return;
  }

  const { data: pending } = await admin
    .from("schedules")
    .select("id, ministry_id, member:ministry_members!inner(profile_id)")
    .eq("member.profile_id", profile.id)
    .eq("status", "pendente")
    .eq("published", true)
    .order("created_at", { ascending: false })
    .limit(1);
  const schedule = pending?.[0];
  if (!schedule) {
    await reply("Não encontrei nenhuma escala sua aguardando resposta no momento.");
    return;
  }

  // shortcut: any até a migration 20261118210000 ser aplicada e os tipos
  // regenerados (respond_to_schedule_as ainda não existe em types/database.ts).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rpc = admin.rpc.bind(admin) as unknown as (fn: string, args: object) => Promise<{ error: any }>;
  const { error } = await rpc("respond_to_schedule_as", {
    p_profile_id: profile.id,
    p_schedule_id: schedule.id,
    p_status: isConfirm ? "confirmado" : "recusado",
    p_reason: isConfirm ? null : "Respondido via WhatsApp (sem motivo detalhado)",
    p_swap: false,
  });

  await reply(
    error ? "Não consegui registrar sua resposta agora, tente pelo site." : isConfirm ? "Prontinho, presença confirmada! ✅" : "Ok, avisei o líder. 🙏"
  );

  if (!error) {
    revalidatePath(`/lider/${schedule.ministry_id}/pendencias`);
    revalidatePath("/minha-agenda");
    revalidatePath("/agenda");
    revalidatePath("/dashboard");
  }
}
