/**
 * Select nativo estilizado.
 * Escolha deliberada: o <select> do navegador funciona dentro de <form> com
 * server actions sem JS extra e é acessível no celular. Se precisar de busca
 * ou multi-seleção no futuro, troque pelo Select do Radix.
 *
 * Cores da lista aberta: `[&_option]` (e não `[&>option]`) para valer também dentro de
 * <optgroup>; `color-scheme: dark` faz o Windows/Chrome desenhar o menu escuro.
 * Sem isso, no Windows as opções podem sair texto branco em fundo branco (invisíveis).
 */
import * as React from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";

function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className="relative">
      <select
        className={cn(
          "h-10 w-full appearance-none rounded-lg border border-input bg-card pl-3 pr-8 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35 disabled:opacity-50 [&_option]:bg-card [&_option]:text-foreground [&_optgroup]:bg-card [&_optgroup]:text-muted-foreground",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 opacity-60" />
    </div>
  );
}

export { NativeSelect };
