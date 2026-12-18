/** Ministérios ativos com funções, para os formulários de pedido de apoio. */
import type { createClient } from "@/lib/supabase/server";

export type MinistryWithRoles = { id: string; name: string; roles: { id: string; name: string }[] };

export async function loadMinistriesWithRoles(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<MinistryWithRoles[]> {
  const { data } = await supabase
    .from("ministries")
    .select("id, name, scales_enabled, roles:ministry_roles!ministry_roles_ministry_id_fkey(id, name)")
    .eq("is_active", true)
    .eq("sees_all", false)
    .order("name");
  return (data ?? [])
    .filter((m) => m.roles.length > 0)
    .map((m) => ({ id: m.id, name: m.name, roles: [...m.roles].sort((a, b) => a.name.localeCompare(b.name)) }));
}
