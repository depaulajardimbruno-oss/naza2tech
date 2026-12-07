/**
 * Cor de cada ministério na agenda. Determinística (mesma cor sempre, sem coluna no banco).
 * Evento geral da igreja usa o violeta da marca. A cor é só apoio visual:
 * o nome do ministério sempre aparece em texto.
 */
// Tons médios: legíveis como borda/ponto sobre o fundo claro (porcelana).
const PALETTE = ["#20a2e3", "#00a36a", "#d99a1e", "#f25c75", "#9f73e6", "#14a3a3", "#e07a34", "#de62de"];
export const CHURCH_COLOR = "#5465ff";

export function ministryColor(ministryId: string | null) {
  if (!ministryId) return CHURCH_COLOR;
  let h = 0;
  for (const ch of ministryId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
