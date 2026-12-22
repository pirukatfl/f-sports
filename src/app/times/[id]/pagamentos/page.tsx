import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { Payments } from '@/components/Payments';
import { TopBar } from '@/components/TopBar';
import { isUuid } from '@/lib/lineup';
import { PAY } from '@/lib/payments';
import { PaymentsReadError, readPayments, type PaymentsData } from '@/lib/payments-write';
import { createClient, getUser } from '@/lib/supabase/server';
import { markGamePaid, markMonthly, saveBilling, savePix, savePlan } from '../actions';

export const metadata: Metadata = { title: 'Pagamentos do time' };

type Props = { params: Promise<{ id: string }> };

/**
 * Pagamentos do time (fase 9): o dono e os administradores do time definem a cobrança e marcam quem pagou; o jogador vê
 * só a própria situação. Quem pode o quê é do banco (RLS e funções); aqui `manage` só decide quais controles aparecem.
 */
export default async function TeamPaymentsPage({ params }: Props) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [supabase, user] = await Promise.all([createClient(), getUser()]);
  const [teamRes, meRes] = await Promise.all([
    supabase.from('teams').select('id, name, owner_id').eq('id', id).maybeSingle(),
    user ? supabase.from('team_members').select('role').eq('team_id', id).eq('user_id', user.id).maybeSingle() : null,
  ]);
  if (teamRes.error || meRes?.error) throw new Error('pagamentos: leitura falhou');
  const team = teamRes.data;
  if (!team) notFound();
  const manage = user != null && (team.owner_id === user.id || meRes?.data?.role === 'manager');
  // Uma leitura que falha não derruba a página: mostra a etapa e o código (nunca o texto do banco) para a conferência.
  let data: PaymentsData | null = null;
  let failed: PaymentsReadError | null = null;
  try {
    data = await readPayments(supabase, team.id);
  } catch (e) {
    if (!(e instanceof PaymentsReadError)) throw e;
    failed = e;
  }

  const base = `/times/${team.id}`;
  return (
    <div className="frame">
      <TopBar current="campinho" teamHref={base} />
      <main className="grow">
        <section className="section strong tinted roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <div>
              <Link className="btn btn-sm" style={{ minHeight: 44 }} href={base}>
                {PAY.back}
              </Link>
            </div>
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <span className="label accent" style={{ overflowWrap: 'anywhere' }}>
                {team.name}
              </span>
              <h1 className="headline-md">{PAY.title}</h1>
            </div>
          </div>
        </section>
        <section className="section roomy">
          <div style={{ maxWidth: 640, width: '100%' }}>
            {failed ? (
              <p className="muted">
                Não foi possível ler os pagamentos agora. Tente de novo. Detalhe: {failed.step}, {failed.code ?? 'sem código'}.
              </p>
            ) : (
            <Payments
              teamId={team.id}
              teamName={team.name}
              manage={manage}
              me={user?.id ?? null}
              data={data}
              actions={{ billing: saveBilling, pix: savePix, plan: savePlan, monthly: markMonthly, game: markGamePaid }}
            />
            )}
          </div>
        </section>
      </main>
      <BottomNav current="campinho" teamId={team.id} />
    </div>
  );
}
