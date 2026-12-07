/** Rótulos e cores dos pedidos de apoio (usado nas telas da Secretaria e do líder). */
import type { Enums } from "@/types/database";

export type SupportStatus = Enums<"support_status">;

export const SUPPORT_LABEL: Record<SupportStatus, string> = {
  pendente: "Aguardando líder",
  aprovado: "Aprovado",
  ajuste: "Pediu ajuste",
  recusado: "Recusado",
};

export const SUPPORT_VARIANT: Record<SupportStatus, "warning" | "success" | "destructive" | "secondary"> = {
  pendente: "secondary",
  aprovado: "success",
  ajuste: "warning",
  recusado: "destructive",
};

export type SupportRoleRow = {
  ministry_role_id: string;
  quantity: number;
  offered: number | null;
  role: { name: string } | null;
};

/** "2 Projeção, 1 Câmera" (usa a oferta do líder quando `offered` = true). */
export function rolesText(roles: SupportRoleRow[], offered = false) {
  return roles
    .map((r) => `${offered ? (r.offered ?? r.quantity) : r.quantity} ${r.role?.name ?? "pessoa"}`)
    .join(", ");
}

/** "15/dez" */
export function shortDate(d: string) {
  const mon = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" })
    .format(new Date(`${d}T12:00:00Z`))
    .replace(".", "");
  return `${Number(d.slice(8))}/${mon}`;
}
