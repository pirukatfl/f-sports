'use client';

import { useTransition } from 'react';
import { useToast } from '@/components/Toaster';
import type { GuestResult } from '@/lib/guests';
import { ConfirmInline } from './ConfirmInline';
import { CopyButton, ShareButton } from './ShareButton';

/** Link público de convidados (D-03, D-04): desligado por padrão; quem administra liga, troca ou desliga. */
export function GuestLinkCard({
  teamId,
  teamName,
  site,
  link,
  action,
}: {
  teamId: string;
  teamName: string;
  /** siteUrl() do servidor. */
  site: string;
  link: { token: string; active: boolean } | null;
  action: (teamId: string, active: boolean, rotate: boolean) => Promise<GuestResult>;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const on = link?.active === true;
  const url = on ? `${site}/j/${link.token}` : '';

  async function set(active: boolean, rotate = false): Promise<string | null> {
    const r = await action(teamId, active, rotate).catch((): GuestResult => ({ ok: false, msg: 'Não foi possível salvar.' }));
    if (!r.ok) return r.msg;
    if (r.msg) toast.success(r.msg);
    return null;
  }
  const toggle = () =>
    start(async () => {
      const error = await set(!on);
      if (error) toast.error(error);
    });

  return (
    <div className="card">
      <span className="label accent">Link de convidados</span>
      <p className="small muted">
        Quem tem o link entra no jogo só com o nome, sem criar conta. Vê o time, a data, o local e as vagas, nunca os nomes do
        elenco.
      </p>
      {on && (
        <>
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <p style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{url}</p>
            <CopyButton text={url} label="Copiar link de convidados" />
          </div>
          <ShareButton text={`Vem jogar com o ${teamName}! Coloque seu nome na lista: ${url}`} label="Chamar convidado" className="btn btn-block" />
        </>
      )}
      <div className="row">
        <button type="button" className={on ? 'btn btn-sm' : 'btn btn-dark'} style={{ minHeight: 44 }} aria-disabled={pending || undefined} onClick={toggle}>
          {pending ? 'Salvando…' : on ? 'Desligar link' : 'Ligar link de convidados'}
        </button>
        {on && (
          <ConfirmInline
            trigger="Trocar link"
            question="O link atual deixa de valer para quem já recebeu. Trocar?"
            confirmLabel="Trocar link"
            cancelLabel="Manter"
            pendingLabel="Trocando…"
            groupLabel="Confirmar a troca do link"
            tall
            onConfirm={() => set(true, true)}
          />
        )}
      </div>
    </div>
  );
}
