/** Guard da Agenda da igreja: só ADM ou Secretaria. */
import { requireCalendarManager } from "@/lib/auth/session";

export default async function SecretariaLayout({ children }: LayoutProps<"/secretaria">) {
  await requireCalendarManager();
  return children;
}
