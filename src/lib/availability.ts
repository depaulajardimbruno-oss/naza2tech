/**
 * DISPONIBILIDADE: helpers usados pela tela do voluntário (/disponibilidade)
 * e pelas telas do líder (Escalas, Pendências).
 *
 * Padrão = disponível. Uma marcação diz quando a pessoa NÃO pode, de 3 jeitos
 * (enum unavailability_kind): evento | periodo | recorrente (culto fixo).
 * A RPC event_unavailability(ids) devolve, por evento, quem está indisponível.
 */
import type { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

type Client = Awaited<ReturnType<typeof createClient>>;
export type UnavailabilityRow = Database["public"]["Functions"]["event_unavailability"]["Returns"][number];

/** "2027-01-10" -> "10/01" */
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Texto curto do motivo, para o líder: "Viagem (10/01–18/01)", "Não serve em Culto X", "Marcou que não pode neste evento". */
export function unavailabilityLabel(u: Pick<UnavailabilityRow, "kind" | "reason" | "starts_on" | "ends_on" | "template_title">) {
  if (u.kind === "periodo") {
    const range = u.starts_on && u.ends_on ? `${ddmm(u.starts_on)}–${ddmm(u.ends_on)}` : "";
    return u.reason ? `${u.reason} (${range})` : `Fora de ${range}`;
  }
  if (u.kind === "recorrente") return `Não serve em ${u.template_title ?? "culto fixo"}`;
  return u.reason || "Marcou que não pode neste evento";
}

/**
 * Mapa evento -> (profile_id -> motivo) para uma lista de eventos.
 * Respeita o RLS: líder/vice só enxerga as pessoas dos ministérios que lidera.
 */
export async function unavailabilityByEvent(supabase: Client, eventIds: string[]) {
  const map = new Map<string, Map<string, string>>();
  if (!eventIds.length) return map;
  const { data } = await supabase.rpc("event_unavailability", { p_event_ids: eventIds });
  for (const u of data ?? []) {
    const m = map.get(u.event_id) ?? new Map<string, string>();
    // Mais de uma marcação para a mesma pessoa/evento: junta os motivos.
    const label = unavailabilityLabel(u);
    m.set(u.profile_id, m.has(u.profile_id) ? `${m.get(u.profile_id)}; ${label}` : label);
    map.set(u.event_id, m);
  }
  return map;
}
