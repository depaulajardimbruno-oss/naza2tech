"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** `scales: true` = aba só aparece quando o ministério usa escala. */
const TABS = [
  { href: "/pedidos", label: "Pedidos", scales: false },
  { href: "/agenda", label: "Agenda do mês", scales: true },
  { href: "/escalas", label: "Escala", scales: true },
  { href: "/pendencias", label: "Pendências", scales: true },
  { href: "/membros", label: "Equipe", scales: false },
  { href: "/eventos", label: "Eventos", scales: false },
];

export function LeaderTabs({ base, scalesEnabled }: { base: string; scalesEnabled: boolean }) {
  const pathname = usePathname();
  return (
    <div className="-mx-4 mb-6 flex gap-1 overflow-x-auto border-b px-4 md:mx-0 md:px-0">
      {TABS.filter((t) => scalesEnabled || !t.scales).map((t) => {
        const href = base + t.href;
        const active = pathname.startsWith(href);
        return (
          <Link
            key={t.href}
            href={href}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap",
              active ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
