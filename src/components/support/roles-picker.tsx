"use client";
/**
 * Quantas pessoas de cada função (contador − / +). Controlado: `value` = { roleId: quantidade }.
 * Função com 0 não entra no pedido.
 */
import { MinusIcon, PlusIcon } from "lucide-react";

export type Counts = Record<string, number>;

export function RolesPicker({
  roles,
  value,
  onChange,
  max = 50,
}: {
  roles: { id: string; name: string }[];
  value: Counts;
  onChange: (v: Counts) => void;
  max?: number;
}) {
  const set = (id: string, n: number) => onChange({ ...value, [id]: Math.max(0, Math.min(max, n)) });
  return (
    <ul className="space-y-1.5">
      {roles.map((r) => {
        const n = value[r.id] ?? 0;
        return (
          <li key={r.id} className="flex items-center justify-between gap-3">
            <span className={n ? "text-sm font-medium" : "text-sm text-muted-foreground"}>{r.name}</span>
            <span className="flex items-center gap-1">
              <button
                type="button"
                aria-label={`Menos ${r.name}`}
                onClick={() => set(r.id, n - 1)}
                disabled={n === 0}
                className="grid size-8 cursor-pointer place-items-center rounded-full border hover:bg-accent disabled:cursor-default disabled:opacity-40"
              >
                <MinusIcon className="size-3.5" />
              </button>
              <span className="w-7 text-center text-sm tabular-nums" aria-live="polite">
                {n}
              </span>
              <button
                type="button"
                aria-label={`Mais ${r.name}`}
                onClick={() => set(r.id, n + 1)}
                className="grid size-8 cursor-pointer place-items-center rounded-full border hover:bg-accent"
              >
                <PlusIcon className="size-3.5" />
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Counts -> [{ role_id, quantity }] só com as funções > 0. */
export const toRoles = (c: Counts) =>
  Object.entries(c)
    .filter(([, n]) => n > 0)
    .map(([role_id, quantity]) => ({ role_id, quantity }));
