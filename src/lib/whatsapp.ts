/**
 * Envio de WhatsApp com DOIS provedores, escolhidos por variável de ambiente:
 *
 *   WHATSAPP_PROVIDER=evolution  -> Evolution API (gateway self-hosted sobre um
 *                                   número real; grátis, mas não oficial).
 *   WHATSAPP_PROVIDER=meta       -> WhatsApp Cloud API oficial da Meta (pago por
 *                                   mensagem; avisos fora da janela de 24h só
 *                                   com modelos (templates) aprovados).
 *
 * NOTIFY_PROVIDER=whatsapp continua sendo o liga/desliga geral (sem isso, ou
 * faltando credenciais do provedor ativo, nada é enviado — ex.: dev local).
 * Sem WHATSAPP_PROVIDER, assume "evolution" (comportamento anterior).
 *
 * Dois tipos de envio:
 *   - sendWhatsApp(texto livre): respostas do bot. Na Meta só funciona dentro da
 *     janela de 24h, o que é sempre o caso aqui (a pessoa acabou de escrever).
 *   - sendWhatsAppNotice(aviso): mensagens que o app inicia (escala publicada,
 *     lembrete). Na Evolution vai o `text`; na Meta vai o template com `params`.
 *
 * O texto dos templates que precisam existir na Meta está em WA_TEMPLATES e no
 * README (seção WhatsApp). A Edge Function send-reminders repete esta lógica em
 * Deno (não importa de src/) — mudou aqui, confira lá.
 *
 * shortcut: o payload do sendText é o documentado para Evolution API v2
 * ({ number, text }, header apikey). Confira contra a versão real da instância.
 */
import "server-only";
import { phoneDigits } from "@/lib/phone";

export type WhatsAppProvider = "evolution" | "meta";
type SendResult = { ok: boolean; error?: string };

/**
 * Modelos que precisam estar APROVADOS na Meta (categoria Utilidade, pt_BR).
 * A ordem de `params` é a ordem de {{1}}, {{2}}... no corpo do template.
 */
export const WA_TEMPLATES = {
  escala_publicada: {
    name: "escala_publicada",
    // Oi {{1}}! Você foi escalado(a) para *{{2}}* em {{3}} às {{4}} ({{5}} · {{6}}).
    // Botões de resposta rápida: "Confirmar" | "Não posso"
    params: ["nome", "evento", "data", "hora", "ministerio", "cargo"],
  },
  lembrete_escala: {
    name: "lembrete_escala",
    // Lembrete, {{1}}: amanhã você está escalado(a) em *{{2}}* às {{3}} ({{4}} · {{5}}).
    params: ["nome", "evento", "hora", "ministerio", "cargo"],
  },
} as const;
export type WhatsAppTemplate = keyof typeof WA_TEMPLATES;

export function whatsappProvider(): WhatsAppProvider {
  return process.env.WHATSAPP_PROVIDER === "meta" ? "meta" : "evolution";
}

function providerReady(p: WhatsAppProvider) {
  if (p === "meta") return !!process.env.META_WA_TOKEN && !!process.env.META_WA_PHONE_NUMBER_ID;
  return !!process.env.EVOLUTION_API_URL && !!process.env.EVOLUTION_API_KEY && !!process.env.EVOLUTION_INSTANCE;
}

export function whatsappConfigured(p: WhatsAppProvider = whatsappProvider()) {
  return process.env.NOTIFY_PROVIDER === "whatsapp" && providerReady(p);
}

/** Número no formato internacional só com dígitos (5519999999999). Aceita JID/wa_id que já vem com 55. */
function toIntl(phone: string) {
  const raw = phone.split("@")[0].replace(/\D/g, "");
  if (raw.startsWith("55") && raw.length >= 12) return raw;
  const d = phoneDigits(raw);
  return d.length >= 10 ? `55${d}` : null;
}

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<SendResult> {
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}: ${(await r.text().catch(() => "")).slice(0, 500)}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro desconhecido" };
  }
}

function metaUrl() {
  const v = process.env.META_GRAPH_VERSION || "v24.0";
  return `https://graph.facebook.com/${v}/${process.env.META_WA_PHONE_NUMBER_ID}/messages`;
}
const metaAuth = () => ({ Authorization: `Bearer ${process.env.META_WA_TOKEN}` });

function evolutionSend(to: string, text: string) {
  return post(
    `${process.env.EVOLUTION_API_URL}/message/sendText/${process.env.EVOLUTION_INSTANCE}`,
    { apikey: process.env.EVOLUTION_API_KEY! },
    { number: to, text }
  );
}

/** Parâmetro de template da Meta não aceita vazio, quebra de linha nem 4+ espaços seguidos. */
function metaParam(v: string) {
  const t = v.replace(/\s+/g, " ").trim();
  return { type: "text", text: t || "-" };
}

/**
 * Texto livre. `provider` força o provedor (o webhook responde pelo mesmo
 * provedor por onde a mensagem chegou, mesmo que o ativo seja outro).
 */
export async function sendWhatsApp(phone: string, text: string, provider: WhatsAppProvider = whatsappProvider()): Promise<SendResult> {
  if (!whatsappConfigured(provider)) return { ok: false, error: "WhatsApp não configurado" };
  const to = toIntl(phone);
  if (!to) return { ok: false, error: "Telefone inválido" };
  if (provider === "meta") {
    return post(metaUrl(), metaAuth(), {
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: text, preview_url: false },
    });
  }
  return evolutionSend(to, text);
}

/** Aviso iniciado pelo app: template na Meta, texto pronto na Evolution. */
export async function sendWhatsAppNotice(
  phone: string,
  notice: { template: WhatsAppTemplate; params: string[]; text: string }
): Promise<SendResult> {
  const provider = whatsappProvider();
  if (!whatsappConfigured(provider)) return { ok: false, error: "WhatsApp não configurado" };
  const to = toIntl(phone);
  if (!to) return { ok: false, error: "Telefone inválido" };
  if (provider === "evolution") return evolutionSend(to, notice.text);

  const tpl = WA_TEMPLATES[notice.template];
  if (notice.params.length !== tpl.params.length) {
    return { ok: false, error: `Template ${tpl.name} espera ${tpl.params.length} parâmetros` };
  }
  return post(metaUrl(), metaAuth(), {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: {
      name: tpl.name,
      language: { code: process.env.META_WA_TEMPLATE_LANG || "pt_BR" },
      components: [{ type: "body", parameters: notice.params.map(metaParam) }],
    },
  });
}
