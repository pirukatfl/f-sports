import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { isUuid } from '@/lib/lineup';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Confirmar presença' };

/**
 * Link fixo da presença do time, para mandar no grupo: vale para o jogo desta semana e para os próximos. Sem login, o
 * proxy manda entrar e volta para cá. Quem é do time cai direto na aba Jogo.
 */
export default async function PresenceLinkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  // A RLS só mostra o time a quem é dele.
  const { data, error } = await supabase.from('teams').select('id').eq('id', id).maybeSingle();
  if (error) throw new Error('time: leitura falhou');
  if (data) redirect(`/times/${id}?ver=elenco#jogo`);

  return (
    <div className="frame">
      <main className="grow">
        <section className="section roomy">
          <h1 className="headline">Você não está neste time</h1>
          <p className="muted">
            Para confirmar presença, entre no time primeiro: peça o link de convite a quem mandou este e depois abra este
            link de novo. Se você já é do time, confira se entrou com a conta certa.
          </p>
          <div className="row">
            <Link className="btn btn-dark" href="/times">
              Ir para Meus times
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
