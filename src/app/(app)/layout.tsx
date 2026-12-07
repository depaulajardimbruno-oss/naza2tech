/**
 * Layout da área logada.
 *
 * 1. Exige sessão (redireciona para /login se não houver).
 * 2. Monta o menu conforme os PAPÉIS da pessoa (uma pessoa pode ter vários):
 *    - Administração          (ADM)
 *    - Agenda da igreja       (ADM e Secretaria): calendário, novo evento, solicitações
 *    - "<Ministério> · você lidera"  (um bloco por ministério que lidera ou é vice)
 *    - Você também serve      (ministérios em que é voluntário)
 *    - Para você              (minha agenda, disponibilidade, conta)
 *    Os itens sem grupo (Início, Agenda, Minhas escalas, Disponibilidade) são a barra inferior do mobile.
 * 3. Conta pendências para os selos (pedidos recebidos, solicitações que pedem atenção,
 *    agendas abertas para marcar disponibilidade).
 * 4. Entrega tudo ao AppShell (client) que só desenha.
 *
 * O menu é UX. A segurança de verdade está no RLS e nos `require*()` de cada página.
 */
import { displayEmail } from "@/lib/login-id";
import { requireSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { AppShell, type NavItem } from "@/components/layout/app-shell";
import { todayBR } from "@/lib/format";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  const supabase = await createClient();
  const today = todayBR();

  const led = session.memberships.filter((m) => m.is_leader || m.is_vice_leader);
  const served = session.memberships.filter((m) => !m.is_leader && !m.is_vice_leader);
  const memberIds = session.memberships.map((m) => m.ministry_id);

  // Contagens para os selos (em paralelo; cada uma só roda se fizer sentido para o papel).
  const [pendingRes, attentionRes, windowsRes, answeredRes] = await Promise.all([
    led.length
      ? supabase
          .from("support_requests")
          .select("ministry_id")
          .eq("status", "pendente")
          .in(
            "ministry_id",
            led.map((m) => m.ministry_id),
          )
      : Promise.resolve({ data: [] as { ministry_id: string }[] }),
    session.managesCalendar
      ? supabase
          .from("support_requests")
          .select("id", { count: "exact", head: true })
          .in("status", ["recusado", "ajuste"])
          .is("dismissed_at", null)
      : Promise.resolve({ count: 0 }),
    memberIds.length
      ? supabase
          .from("agenda_windows")
          .select("id, ministry_id, month")
          .in("ministry_id", memberIds)
          .is("closed_at", null)
          .gte("deadline", today)
      : Promise.resolve({ data: [] as { id: string; ministry_id: string; month: string }[] }),
    memberIds.length
      ? supabase
          .from("availability_responses")
          .select("ministry_id, event:events(event_date)")
          .eq("profile_id", session.userId)
          .gte("event.event_date", today)
      : Promise.resolve({ data: [] as { ministry_id: string; event: { event_date: string } | null }[] }),
  ]);

  const pendingBy = new Map<string, number>();
  for (const r of pendingRes.data ?? []) pendingBy.set(r.ministry_id, (pendingBy.get(r.ministry_id) ?? 0) + 1);

  // Agenda aberta em que a pessoa ainda não marcou nada naquele mês.
  const answered = new Set(
    (answeredRes.data ?? []).filter((a) => a.event).map((a) => `${a.ministry_id}|${a.event!.event_date.slice(0, 7)}`),
  );
  const nameOf = new Map(session.memberships.map((m) => [m.ministry_id, m.ministry.name]));
  const openToAnswer = (windowsRes.data ?? []).filter((w) => !answered.has(`${w.ministry_id}|${w.month.slice(0, 7)}`));
  const availabilityBadge =
    openToAnswer.length === 1
      ? `${nameOf.get(openToAnswer[0].ministry_id)} aberta`
      : openToAnswer.length > 1
        ? `${openToAnswer.length} abertas`
        : undefined;

  const nav: NavItem[] = [
    { href: "/dashboard", label: "Início", icon: "dashboard" },
    { href: "/agenda", label: "Agenda", icon: "calendar" },
    { href: "/minha-agenda", label: "Minhas escalas", icon: "user" },
    {
      href: "/disponibilidade",
      label: "Disponibilidade",
      short: "Disponível",
      icon: "calendarOff",
      badge: availabilityBadge,
      tone: "warn",
    },
  ];

  if (session.isAdmin) {
    const g = "Administração";
    nav.push(
      { href: "/admin/ministerios", label: "Ministérios", icon: "church", group: g },
      { href: "/admin/usuarios", label: "Pessoas e permissões", icon: "users", group: g },
      { href: "/admin/escalas", label: "Escalas", icon: "shield", group: g },
      { href: "/admin/eventos", label: "Eventos", icon: "calendar", group: g },
    );
  }

  if (session.managesCalendar) {
    const g = "Agenda da igreja";
    const attention = attentionRes.count ?? 0;
    nav.push(
      { href: "/secretaria", label: "Calendário", icon: "calendar", group: g, exact: true },
      { href: "/secretaria/eventos/novo", label: "Novo evento", icon: "plus", group: g },
      {
        href: "/secretaria/solicitacoes",
        label: "Solicitações",
        icon: "inbox",
        group: g,
        badge: attention ? String(attention) : undefined,
        tone: "warn",
      },
    );
  }

  for (const m of led) {
    const g = `${m.ministry.name} · você lidera`;
    const pending = pendingBy.get(m.ministry_id) ?? 0;
    const base = `/lider/${m.ministry_id}`;
    nav.push(
      {
        href: `${base}/pedidos`,
        label: "Pedidos recebidos",
        icon: "inbox",
        group: g,
        badge: pending ? String(pending) : undefined,
        tone: "warn",
      },
      { href: `${base}/agenda`, label: "Agenda do mês", icon: "calendar", group: g },
      { href: `${base}/escalas`, label: "Escala", icon: "shield", group: g },
      { href: `${base}/membros`, label: "Equipe", icon: "users", group: g },
    );
  }

  // Ministérios em que serve (visão de membro). Quem é de um ministério com "visão geral"
  // (Pastoral e Secretaria) vê TODOS os ministérios ativos (somente leitura; o RLS garante).
  let visible = served.map((m) => ({
    id: m.ministry_id,
    name: m.role ? `${m.ministry.name} · ${m.role.name}` : m.ministry.name,
  }));
  if (session.seesAll) {
    const { data: all } = await supabase.from("ministries").select("id, name").eq("is_active", true).order("name");
    const ledIds = new Set(led.map((m) => m.ministry_id));
    visible = (all ?? []).filter((m) => !ledIds.has(m.id));
  }
  const servesLabel = led.length || session.managesCalendar ? "Você também serve" : "Seus ministérios";
  for (const m of visible) {
    nav.push({ href: `/ministerios/${m.id}`, label: m.name, icon: "church", group: servesLabel });
  }

  nav.push({ href: "/conta", label: "Minha conta", icon: "user", group: "Para você" });

  // Selos de papel (aparecem sob o nome).
  const roles: { label: string; strong?: boolean }[] = [];
  if (session.isAdmin) roles.push({ label: "Admin", strong: true });
  if (session.isSecretaria) roles.push({ label: "Secretaria", strong: true });
  for (const m of led) roles.push({ label: `${m.is_leader ? "Líder" : "Vice"} · ${m.ministry.name}`, strong: true });
  for (const m of served) roles.push({ label: `Voluntário · ${m.ministry.name}` });

  return (
    <AppShell
      nav={nav}
      roles={roles}
      userName={session.profile.full_name || displayEmail(session.email) || "Usuário"}
    >
      {children}
    </AppShell>
  );
}
