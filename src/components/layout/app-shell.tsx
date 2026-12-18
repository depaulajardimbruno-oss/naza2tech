/**
 * AppShell: estrutura visual da área logada.
 *
 * Desktop: sidebar fixa à esquerda com o nome, os papéis da pessoa e as seções
 * do menu (Administração, Agenda da igreja, "<Ministério> · você lidera",
 * Você também serve, Para você).
 * Mobile: cabeçalho com botão de menu (gaveta lateral com as mesmas seções) e
 * barra inferior com os itens principais.
 * A lista de itens vem pronta do layout (server), já filtrada pelo perfil; este componente só desenha.
 */
"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  CalendarDaysIcon,
  CalendarOffIcon,
  LayoutDashboardIcon,
  UsersIcon,
  ShieldIcon,
  ChurchIcon,
  LogOutIcon,
  UserIcon,
  PlusIcon,
  InboxIcon,
  MenuIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Brand } from "@/components/layout/brand";
import { signOut } from "@/lib/auth/actions";

export type NavItem = {
  href: string;
  label: string;
  icon: "dashboard" | "calendar" | "calendarOff" | "users" | "shield" | "church" | "user" | "plus" | "inbox";
  /** Rótulo curto da barra inferior (mobile), quando o normal não cabe. */
  short?: string;
  /** Itens com `group` aparecem em seção separada. Sem grupo = itens principais (barra inferior no mobile). */
  group?: string;
  /** Selo à direita (contagem de pendências, "Louvor aberta"...). */
  badge?: string;
  tone?: "warn" | "ok";
  /** Ativo só na rota exata (para um item que é prefixo de outros). */
  exact?: boolean;
};

export type RoleChip = { label: string; strong?: boolean };

const ICONS: Record<NavItem["icon"], LucideIcon> = {
  dashboard: LayoutDashboardIcon,
  calendar: CalendarDaysIcon,
  calendarOff: CalendarOffIcon,
  users: UsersIcon,
  shield: ShieldIcon,
  church: ChurchIcon,
  user: UserIcon,
  plus: PlusIcon,
  inbox: InboxIcon,
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function Badge({ item }: { item: NavItem }) {
  if (!item.badge) return null;
  return (
    <span
      className={cn(
        "ml-auto shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
        item.tone === "ok" ? "bg-success-tint text-success-ink" : "bg-warning-tint text-warning-ink",
      )}
    >
      {item.badge}
    </span>
  );
}

function Who({ userName, roles }: { userName: string; roles: RoleChip[] }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-xs font-medium">
        {initials(userName)}
      </span>
      <div className="min-w-0 space-y-1">
        <p className="truncate text-sm font-medium">{userName}</p>
        {roles.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {roles.map((r) => (
              <span
                key={r.label}
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-medium",
                  r.strong ? "bg-accent text-foreground" : "bg-muted text-muted-foreground",
                )}
              >
                {r.label}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function NavSections({
  nav,
  isActive,
  onNavigate,
}: {
  nav: NavItem[];
  isActive: (n: NavItem) => boolean;
  onNavigate?: () => void;
}) {
  const groups = Array.from(new Set(nav.map((n) => n.group ?? "")));
  return (
    <>
      {groups.map((g) => (
        <div key={g}>
          {g && <p className="mb-1 px-2 text-xs font-medium text-muted-foreground">{g}</p>}
          <ul className="space-y-0.5">
            {nav
              .filter((n) => (n.group ?? "") === g)
              .map((n) => {
                const Icon = ICONS[n.icon];
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-center gap-2 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground",
                        isActive(n) && "bg-accent font-medium text-foreground",
                      )}
                    >
                      <Icon className="size-4 shrink-0" /> <span className="truncate">{n.label}</span>
                      <Badge item={n} />
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </>
  );
}

function SignOutButton() {
  return (
    <form action={signOut}>
      <button className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent">
        <LogOutIcon className="size-4" /> Sair
      </button>
    </form>
  );
}

export function AppShell({
  nav,
  roles = [],
  userName,
  children,
}: {
  nav: NavItem[];
  roles?: RoleChip[];
  userName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // A gaveta guarda em que página foi aberta: trocou de página (inclusive pelo voltar), fecha sozinha.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const setOpen = (v: boolean) => setOpenAt(v ? pathname : null);

  const isActive = (n: NavItem) => pathname === n.href || (!n.exact && pathname.startsWith(n.href + "/"));
  const mobileItems = nav.filter((n) => !n.group).slice(0, 4);
  const hasAlert = nav.some((n) => n.group && n.badge);

  return (
    <div className="flex min-h-screen">
      {/* Sidebar desktop: FIXA (sticky + altura da tela). Só o conteúdo rola;
          se o menu crescer além da tela, ele rola por dentro (nav com overflow). */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r bg-card md:flex">
        <div className="flex h-16 items-center border-b px-4">
          <Brand />
        </div>
        <div className="border-b p-4">
          <Who userName={userName} roles={roles} />
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto p-3">
          <NavSections nav={nav} isActive={isActive} />
        </nav>
        <div className="border-t p-3">
          <SignOutButton />
        </div>
      </aside>

      {/* Conteúdo */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Cabeçalho mobile: botão de menu + marca + iniciais */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b bg-card/85 pr-4 pl-1.5 backdrop-blur md:hidden">
          <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
            <DialogPrimitive.Trigger
              aria-label="Abrir menu"
              className="relative grid size-11 cursor-pointer place-items-center rounded-full hover:bg-accent"
            >
              <MenuIcon className="size-5" />
              {hasAlert && <span className="absolute top-2.5 right-2.5 size-2 rounded-full bg-warning" />}
            </DialogPrimitive.Trigger>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-primary/35" />
              <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex w-[85%] max-w-80 flex-col rounded-r-3xl bg-card shadow-elevation">
                <div className="flex items-start justify-between gap-2 p-4 pb-3">
                  <div className="space-y-3">
                    <DialogPrimitive.Title asChild>
                      <span className="font-display text-lg">Naza2 Tech</span>
                    </DialogPrimitive.Title>
                    <DialogPrimitive.Description className="sr-only">Menu de navegação</DialogPrimitive.Description>
                    <Who userName={userName} roles={roles} />
                  </div>
                  <DialogPrimitive.Close
                    aria-label="Fechar menu"
                    className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-accent"
                  >
                    <XIcon className="size-4" />
                  </DialogPrimitive.Close>
                </div>
                <nav className="flex-1 space-y-4 overflow-y-auto px-3 pb-3">
                  <NavSections nav={nav} isActive={isActive} onNavigate={() => setOpen(false)} />
                </nav>
                <div className="border-t p-3">
                  <SignOutButton />
                </div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>
          <Brand className="flex-1" />
          <Link
            href="/conta"
            aria-label="Minha conta"
            className="grid size-8 place-items-center rounded-full bg-accent text-xs font-medium"
          >
            {initials(userName)}
          </Link>
        </header>
        <main className="flex-1 p-4 pb-20 md:p-8 md:pb-8">{children}</main>
      </div>

      {/* Barra inferior mobile */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card/90 backdrop-blur md:hidden">
        {mobileItems.map((n) => {
          const Icon = ICONS[n.icon];
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground",
                isActive(n) && "font-medium text-foreground",
              )}
            >
              <Icon className="size-5" /> {n.short ?? n.label}
              {n.badge && <span className="absolute top-1.5 left-1/2 ml-2 size-2 rounded-full bg-warning" />}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
