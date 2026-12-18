"use server";
/**
 * Actions de DISPONIBILIDADE (o próprio voluntário).
 * O RLS garante que cada pessoa só mexe nas próprias marcações (profile_id = auth.uid()).
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireSession } from "@/lib/auth/session";
import { friendlyError, type ActionState } from "./types";

function refresh() {
  revalidatePath("/disponibilidade");
  // Escalas e Pendências do líder mostram quem está indisponível.
  revalidatePath("/lider", "layout");
}

/** Marca/desmarca "não posso" em um evento específico. */
export async function setEventUnavailable(eventId: string, unavailable: boolean): Promise<ActionState> {
  if (!z.string().uuid().safeParse(eventId).success) return { error: "Evento inválido." };
  const s = await requireSession();
  const supabase = await createClient();
  const { error } = unavailable
    ? await supabase.from("unavailability").insert({ profile_id: s.userId, kind: "evento", event_id: eventId })
    : await supabase.from("unavailability").delete().eq("profile_id", s.userId).eq("kind", "evento").eq("event_id", eventId);
  if (error && !error.message.includes("duplicate key")) return { error: friendlyError(error.message) };
  refresh();
  return { ok: unavailable ? "Marcado: você não pode neste evento." : "Marcado: você pode neste evento." };
}

/** Marca/desmarca um culto fixo (todas as ocorrências). */
export async function setTemplateUnavailable(templateId: string, unavailable: boolean): Promise<ActionState> {
  if (!z.string().uuid().safeParse(templateId).success) return { error: "Culto inválido." };
  const s = await requireSession();
  const supabase = await createClient();
  const { error } = unavailable
    ? await supabase.from("unavailability").insert({ profile_id: s.userId, kind: "recorrente", template_id: templateId })
    : await supabase
        .from("unavailability")
        .delete()
        .eq("profile_id", s.userId)
        .eq("kind", "recorrente")
        .eq("template_id", templateId);
  if (error && !error.message.includes("duplicate key")) return { error: friendlyError(error.message) };
  refresh();
  return { ok: unavailable ? "Culto fixo marcado como indisponível." : "Culto fixo liberado." };
}

const periodSchema = z
  .object({
    starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de início"),
    ends_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data de fim"),
    reason: z.string().trim().max(200, "Motivo muito longo (máx. 200)").optional().transform((v) => v || null),
  })
  .refine((v) => v.ends_on >= v.starts_on, { message: "A data de fim vem antes do início." });

/** Período fora (férias, viagem): todos os eventos entre as datas. */
export async function addPeriod(_p: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = periodSchema.safeParse({
    starts_on: fd.get("starts_on"),
    ends_on: fd.get("ends_on"),
    reason: fd.get("reason") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const s = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("unavailability").insert({ profile_id: s.userId, kind: "periodo", ...parsed.data });
  if (error) return { error: friendlyError(error.message) };
  refresh();
  return { ok: "Período adicionado." };
}

export async function removeUnavailability(id: string): Promise<ActionState> {
  const s = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from("unavailability").delete().eq("id", id).eq("profile_id", s.userId);
  if (error) return { error: friendlyError(error.message) };
  refresh();
  return { ok: "Removido." };
}
