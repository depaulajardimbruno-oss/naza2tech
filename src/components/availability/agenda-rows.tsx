"use client";
/**
 * Linhas "Posso / Não posso" de uma agenda aberta. Cada toque salva na hora (setAvailability);
 * tocar de novo na opção marcada desmarca. Mostra o aviso de conflito com outro ministério
 * e a observação quando um período fora / culto fixo já cobre o evento.
 */
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { setAvailability } from "@/lib/actions/agenda";
import { cn } from "@/lib/utils";

export type AgendaRow = {
  eventId: string;
  day: string;
  title: string;
  value: boolean | null;
  clash: string | null;
  note: string | null;
};

export function AgendaRows({ ministryId, rows }: { ministryId: string; rows: AgendaRow[] }) {
  const [, start] = useTransition();
  const [values, setValue] = useOptimistic(
    Object.fromEntries(rows.map((r) => [r.eventId, r.value])) as Record<string, boolean | null>,
    (state, [id, v]: [string, boolean | null]) => ({ ...state, [id]: v }),
  );

  const pick = (id: string, v: boolean) => {
    const next = values[id] === v ? null : v;
    start(async () => {
      setValue([id, next]);
      const r = await setAvailability(ministryId, id, next);
      if (r.error) toast.error(r.error);
    });
  };

  return (
    <ul className="space-y-2">
      {rows.map((r) => {
        const v = values[r.eventId];
        return (
          <li key={r.eventId} className="space-y-1.5 rounded-2xl border bg-card py-2.5 pr-2.5 pl-4">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium first-letter:uppercase">{r.day}</p>
                <p className="truncate text-xs text-muted-foreground">{r.title}</p>
              </div>
              <div role="group" aria-label={r.day} className="flex shrink-0 gap-1">
                <button
                  type="button"
                  aria-pressed={v === true}
                  onClick={() => pick(r.eventId, true)}
                  className={cn(
                    "h-9 cursor-pointer rounded-full border px-3 text-[13px] font-medium",
                    v === true ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent",
                  )}
                >
                  Posso
                </button>
                <button
                  type="button"
                  aria-pressed={v === false}
                  onClick={() => pick(r.eventId, false)}
                  className={cn(
                    "h-9 cursor-pointer rounded-full border px-3 text-[13px] font-medium",
                    v === false ? "border-destructive bg-danger-tint text-danger-ink" : "border-input bg-card hover:bg-accent",
                  )}
                >
                  Não posso
                </button>
              </div>
            </div>
            {v === true && r.clash && (
              <p className="rounded-lg bg-warning-tint px-2 py-1 text-xs text-warning-ink">
                Você também marcou Posso em {r.clash} neste horário
              </p>
            )}
            {r.note && <p className="text-xs text-muted-foreground">{r.note}</p>}
          </li>
        );
      })}
    </ul>
  );
}
