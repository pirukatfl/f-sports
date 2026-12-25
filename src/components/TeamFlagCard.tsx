'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { checkFile } from '@/lib/avatar-image';
import { FLAG_DONE, FLAG_FILE, type TeamFlag } from '@/lib/card-style';
import { toFlagBlob } from '@/lib/flag-image';
import { createClient } from '@/lib/supabase/client';
import type { TeamResult } from '@/lib/team';
import { useToast } from './Toaster';

/**
 * Cartão "Bandeira do time": quem administra envia a imagem (bandeira ou brasão) e escolhe se ela aparece no cartão dos
 * jogadores. O arquivo vai para o bucket team-flags/<time>/ pelo navegador; o endereço e a opção são gravados por
 * set_team_flag (action por props). Quem decide de verdade é o banco: a policy do bucket e a função.
 */
export function TeamFlagCard({
  teamId,
  flag,
  action,
}: {
  teamId: string;
  flag: TeamFlag;
  action: (teamId: string, url: string | null, show: boolean) => Promise<TeamResult>;
}) {
  const toast = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const idle = !busy && !pending;

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = checkFile(file);
    if (problem === 'tipo') return toast.warning('Formato não aceito. Escolha uma imagem JPG, PNG ou WebP.');
    if (problem === 'tamanho') return toast.warning('A imagem passa de 5 MB. Escolha uma menor.');
    setBusy(true);
    try {
      let blob: Blob;
      try {
        blob = await toFlagBlob(file);
      } catch {
        return toast.warning('Não deu para ler essa imagem. Tente outra.');
      }
      const supabase = createClient();
      const path = `${teamId}/${FLAG_FILE}`;
      const up = await supabase.storage.from('team-flags').upload(path, blob, { upsert: true, contentType: blob.type, cacheControl: '3600' });
      if (up.error) return toast.error('Não foi possível enviar a bandeira. Tente de novo.');
      const { publicUrl } = supabase.storage.from('team-flags').getPublicUrl(path).data;
      const r = await action(teamId, `${publicUrl}?v=${Date.now()}`, flag.show);
      if (r.ok) toast.success(FLAG_DONE.set);
      else toast.error(r.msg);
      router.refresh();
    } catch {
      toast.error('Não foi possível enviar a bandeira. Verifique a conexão e tente de novo.');
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    start(async () => {
      const r = await action(teamId, null, flag.show);
      if (!r.ok) return toast.error(r.msg);
      // O arquivo some do bucket depois de o endereço sair do time; falha aqui só deixa um arquivo órfão.
      await createClient().storage.from('team-flags').remove([`${teamId}/${FLAG_FILE}`]);
      toast.success(FLAG_DONE.removed);
      router.refresh();
    });
  }

  function toggle(show: boolean) {
    start(async () => {
      const r = await action(teamId, flag.url, show);
      if (r.ok) toast.success(FLAG_DONE.shown);
      else toast.error(r.msg);
      router.refresh();
    });
  }

  return (
    <section className="card strong stack" style={{ gap: 'var(--gm)' }} aria-labelledby={`bandeira-${teamId}`}>
      <span className="label accent" id={`bandeira-${teamId}`}>Bandeira do time</span>
      <p className="muted">Bandeira ou brasão do time. Aparece no cartão dos jogadores, abaixo da posição.</p>
      {flag.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={flag.url} alt="Bandeira do time" style={{ maxWidth: 160, maxHeight: 110, objectFit: 'contain', alignSelf: 'flex-start' }} />
      ) : (
        <p className="muted">Nenhuma bandeira enviada.</p>
      )}
      <div className="row">
        <label className="btn btn-sm" style={{ minHeight: 44 }} aria-disabled={!idle}>
          {busy ? 'Enviando…' : flag.url ? 'Trocar bandeira' : 'Enviar bandeira'}
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={!idle} onChange={onPick} />
        </label>
        {flag.url && (
          <button type="button" className="btn btn-sm danger" style={{ minHeight: 44 }} disabled={!idle} onClick={remove}>
            Remover bandeira
          </button>
        )}
      </div>
      {flag.url && (
        <label className="check">
          <input type="checkbox" checked={flag.show} disabled={!idle} onChange={(e) => toggle(e.target.checked)} />
          <span>Mostrar a bandeira no cartão</span>
        </label>
      )}
      <p className="muted small">JPG, PNG ou WebP até 5 MB. A proporção da imagem é mantida.</p>
    </section>
  );
}
