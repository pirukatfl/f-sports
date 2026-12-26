'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toaster';
import { createClient } from '@/lib/supabase/client';

/** "Parar de avisar", por time: vale para os lembretes e o aviso de vaga aberta (fase 16). */
export function NoticePrefs({ teams }: { teams: { id: string; name: string; off: boolean }[] }) {
  const toast = useToast();
  const [off, setOff] = useState(() => new Set(teams.filter((t) => t.off).map((t) => t.id)));
  const [busy, setBusy] = useState<string | null>(null);

  async function toggle(id: string, name: string) {
    const stop = !off.has(id);
    setBusy(id);
    const { error } = await createClient().rpc('set_notice_pref', { p_team: id, p_off: stop });
    setBusy(null);
    if (error) return void toast.error('Não foi possível salvar. Verifique a conexão e tente de novo.');
    setOff((s) => {
      const next = new Set(s);
      if (stop) next.add(id);
      else next.delete(id);
      return next;
    });
    toast.success(stop ? `O ${name} não manda mais lembretes para você.` : `Lembretes do ${name} ligados.`);
  }

  return (
    <section className="section roomy" aria-labelledby="notice-prefs">
      <h2 id="notice-prefs" className="label accent">Lembretes por time</h2>
      <p className="muted">Antes do jogo e quando abre vaga para você, nos times que ligaram os lembretes.</p>
      <ul className="list">
        {teams.map((t) => (
          <li key={t.id} className="entry">
            <span style={{ overflowWrap: 'anywhere' }}>{t.name}</span>
            <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} disabled={busy === t.id} onClick={() => toggle(t.id, t.name)}>
              {off.has(t.id) ? 'Voltar a avisar' : 'Parar de avisar'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
