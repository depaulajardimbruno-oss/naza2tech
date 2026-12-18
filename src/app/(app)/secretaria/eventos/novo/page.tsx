/** Novo evento da igreja + ministérios de apoio (Secretaria / ADM). ?data=YYYY-MM-DD pré-preenche a data. */
import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { loadMinistriesWithRoles } from "@/components/support/load";
import { NewChurchEventForm } from "./new-church-event-form";

export default async function NovoEventoPage({ searchParams }: PageProps<"/secretaria/eventos/novo">) {
  const sp = await searchParams;
  const data = typeof sp.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.data) ? sp.data : "";
  const ministries = await loadMinistriesWithRoles(await createClient());

  return (
    <>
      <Link
        href="/secretaria"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" /> Voltar ao calendário
      </Link>
      <PageHeader
        title="Novo evento"
        description="Cadastre o evento e diga de quantas pessoas cada ministério precisa. Os líderes recebem o pedido no WhatsApp."
      />
      <NewChurchEventForm ministries={ministries} defaultDate={data} />
    </>
  );
}
