import { notFound, redirect } from 'next/navigation';
import { isUuid } from '@/lib/lineup';

/** Os pagamentos moram na aba Gestão do time (só dono e administradores): o endereço antigo leva para lá. */
export default async function TeamPaymentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  redirect(`/times/${id}?ver=gestao`);
}
