import { Payments } from '@/components/Payments';
import { PAY } from '@/lib/payments';
import type { PaymentsData } from '@/lib/payments-write';
import { closeGameBilling, markGamePaid, markMonthly, saveBilling, savePix, savePlan } from './actions';

/** Pagamentos do time na aba Jogo do admin (fase 9): os mesmos controles do dono, com as actions do admin. */
export function PaymentsSection({ teamId, data }: { teamId: string; data: PaymentsData | null }) {
  return (
    <section className="section roomy" aria-labelledby="pay-admin-title">
      <div className="stack" style={{ maxWidth: 960, width: '100%' }}>
        <h2 id="pay-admin-title" className="headline-md">
          {PAY.title}
        </h2>
        <Payments
          teamId={teamId}
          manage
          me={null}
          data={data}
          actions={{ billing: saveBilling, pix: savePix, plan: savePlan, monthly: markMonthly, game: markGamePaid, close: closeGameBilling }}
        />
      </div>
    </section>
  );
}
