/** Helpers de data/hora em pt-BR. Datas do banco são "YYYY-MM-DD" (sem fuso) e horas "HH:MM:SS". */

/** "20:30:00" -> "20:30" */
export const hhmm = (t: string) => t.slice(0, 5);

/** "2026-11-22" -> "Domingo, 22 de novembro" (meio-dia evita virar o dia por fuso) */
export function formatDay(date: string) {
  const s = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(
    new Date(`${date}T12:00:00`)
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Data de hoje no fuso de Brasília, "YYYY-MM-DD". */
export function todayBR(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);
}

// ---------- Calendário em grade ----------
// Tudo em UTC de ponta a ponta para o dia nunca "escorregar" por fuso.
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** "2026-11" + n meses -> "2026-12" */
export function shiftMonth(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  return iso(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7);
}

/** "2026-11" -> "Novembro de 2026" */
export function monthTitle(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const s = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1))
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Semanas (domingo a sábado) que cobrem o mês, incluindo dias dos meses vizinhos. */
export function monthWeeks(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const start = new Date(first.getTime() - first.getUTCDay() * 86_400_000);
  const weeks: { date: string; inMonth: boolean }[][] = [];
  for (let w = 0; w < 6; w++) {
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start.getTime() + (w * 7 + i) * 86_400_000);
      return { date: iso(d), inMonth: d.getUTCMonth() === m - 1 };
    });
    if (w >= 4 && !week.some((c) => c.inMonth)) break; // não desenha semana 100% fora do mês
    weeks.push(week);
  }
  return weeks;
}

/**
 * Data/hora relativa em pt-BR para "último acesso": "agora há pouco", "há 3 horas",
 * "ontem", "há 5 dias"; acima de 30 dias mostra a data. null -> "Nunca entrou".
 */
export function lastSeen(iso: string | null) {
  if (!iso) return "Nunca entrou";
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 5) return "Agora há pouco";
  if (min < 60) return `Há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `Há ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return "Ontem";
  if (d <= 30) return `Há ${d} dias`;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" }).format(new Date(iso));
}

/** Data e hora completas em Brasília, ex.: "17/11/2026 20:55". */
export function dateTimeBR(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(
    new Date(iso)
  );
}

/** "Sáb 23/jan · 19h" — rótulo curto (mensagens de WhatsApp, listas no celular). */
export function shortWhen(date: string, time: string) {
  const d = new Date(`${date}T12:00:00`);
  const wd = new Intl.DateTimeFormat("pt-BR", { weekday: "short" }).format(d).replace(".", "");
  const mon = new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(d).replace(".", "");
  const [h, m] = hhmm(time).split(":");
  return `${wd.charAt(0).toUpperCase() + wd.slice(1)} ${Number(date.slice(8))}/${mon} · ${Number(h)}h${m === "00" ? "" : m}`;
}
