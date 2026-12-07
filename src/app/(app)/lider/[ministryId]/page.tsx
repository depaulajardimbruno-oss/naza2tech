/** /lider/[id] redireciona para a aba Pedidos recebidos. */
import { redirect } from "next/navigation";

export default async function LeaderIndex({ params }: PageProps<"/lider/[ministryId]">) {
  const { ministryId } = await params;
  redirect(`/lider/${ministryId}/pedidos`);
}
