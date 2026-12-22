'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmInline } from '@/components/ConfirmInline';
import { useToast } from '@/components/Toaster';
import { CAPTION_MAX, dayText, gameText, type MediaActions, type MediaGame, type MediaItem } from '@/lib/media';
import { shareFile } from '@/lib/share';

type Props = {
  teamId: string;
  item: MediaItem;
  games: MediaGame[];
  canEdit: boolean;
  actions: MediaActions;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onClose: () => void;
};

const TALL = { minHeight: 44 } as const;

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Item aberto. <dialog> nativo: prende o foco, fecha com Esc e devolve o foco a quem abriu. */
export function MediaSheet({ teamId, item, games, canEdit, actions, onPrev, onNext, onClose }: Props) {
  const router = useRouter();
  const toast = useToast();
  const ref = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState(item.url);
  const [broken, setBroken] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [caption, setCaption] = useState(item.caption);
  const [gameId, setGameId] = useState(item.gameId ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // Vídeo não vem assinado na lista: o endereço só é pedido ao abrir.
  useEffect(() => {
    if (item.url) return;
    let alive = true;
    actions.open(item.id).then((u) => { if (alive) { if (u) setUrl(u); else setBroken(true); } });
    return () => { alive = false; };
  }, [item.id, item.url, actions]);

  /**
   * Compartilhar exige um toque recente: o primeiro toque baixa o arquivo, o segundo abre a lista de apps.
   * Sem suporte a compartilhar arquivo, baixa direto.
   */
  async function share() {
    if (file) {
      const result = await shareFile(file);
      if (result === 'unsupported') download(file);
      if (result === 'failed' || result === 'retry') toast.error('Não foi possível compartilhar. Tente de novo ou baixe o arquivo.');
      return;
    }
    if (!url) return;
    setPreparing(true);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('fetch');
      const blob = await res.blob();
      const type = item.kind === 'photo' ? 'image/jpeg' : item.ext === 'mov' ? 'video/quicktime' : 'video/mp4';
      setFile(new File([blob], `${item.kind === 'photo' ? 'foto' : 'video'}-do-time.${item.ext}`, { type }));
    } catch {
      toast.error('Não foi possível baixar o arquivo. Tente de novo.');
    } finally {
      setPreparing(false);
    }
  }

  async function save() {
    setSaving(true);
    try {
      const result = await actions.edit(teamId, item.id, caption, gameId || null);
      if (!result.ok) return toast.error(result.msg);
      toast.success(result.msg ?? 'Salvo.');
      setEditing(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    const result = await actions.remove(teamId, item.id);
    if (!result.ok) return result.msg;
    toast.success(result.msg ?? 'Apagado.');
    onClose();
    router.refresh();
  }

  const label = `${item.kind === 'photo' ? 'Foto' : 'Vídeo'} de ${item.byName}`;

  return (
    <dialog ref={ref} className="media-dialog" aria-label={label} onClose={onClose}>
      <div className="stack">
        <div className="row between">
          <span className="label">{`${item.byName} · ${dayText(item.createdAt)}`}</span>
          <button type="button" className="btn btn-sm" style={TALL} onClick={() => ref.current?.close()}>Fechar</button>
        </div>

        {broken ? (
          <p className="alert warn">
            {item.kind === 'video' ? 'Este aparelho não toca este vídeo. Baixe para assistir.' : 'Não foi possível abrir a foto. Recarregue a página.'}
          </p>
        ) : !url ? (
          <p className="muted">Carregando…</p>
        ) : item.kind === 'photo' ? (
          // eslint-disable-next-line @next/next/no-img-element -- endereço assinado, muda a cada leitura
          <img className="view" src={url} alt={item.caption || label} width={item.width} height={item.height} onError={() => setBroken(true)} />
        ) : (
          <video className="view" src={url} poster={item.thumb ?? undefined} controls playsInline preload="none" onError={() => setBroken(true)} />
        )}

        {item.caption && !editing && <p style={{ overflowWrap: 'anywhere' }}>{item.caption}</p>}

        <div className="row">
          <button type="button" className="btn btn-sm btn-accent" style={TALL} disabled={!url || preparing} onClick={share}>
            {preparing ? 'Preparando…' : file ? 'Compartilhar agora' : 'Compartilhar'}
          </button>
          {file && (
            <button type="button" className="btn btn-sm" style={TALL} onClick={() => download(file)}>Baixar</button>
          )}
          <button type="button" className="btn btn-sm" style={TALL} disabled={!onPrev} onClick={() => onPrev?.()}>Anterior</button>
          <button type="button" className="btn btn-sm" style={TALL} disabled={!onNext} onClick={() => onNext?.()}>Próximo</button>
        </div>

        {canEdit && editing && (
          <div className="stack-xs">
            <label className="field">
              <span>Legenda</span>
              <input className="input" value={caption} maxLength={CAPTION_MAX} onChange={(e) => setCaption(e.target.value)} />
            </label>
            <label className="field">
              <span>Jogo</span>
              <select className="input" value={gameId} onChange={(e) => setGameId(e.target.value)}>
                <option value="">Sem jogo</option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>{gameText(g.startsAt)}</option>
                ))}
              </select>
            </label>
            <div className="row">
              <button type="button" className="btn btn-sm btn-dark" style={TALL} disabled={saving} onClick={save}>
                {saving ? 'Salvando…' : 'Salvar'}
              </button>
              <button type="button" className="btn btn-sm" style={TALL} disabled={saving} onClick={() => setEditing(false)}>Cancelar</button>
            </div>
          </div>
        )}

        {canEdit && !editing && (
          <div className="row">
            <button type="button" className="btn btn-sm" style={TALL} onClick={() => setEditing(true)}>Editar legenda e jogo</button>
            <ConfirmInline
              trigger="Apagar"
              question="Apagar este item do álbum? Não dá para desfazer."
              confirmLabel="Apagar"
              cancelLabel="Manter"
              pendingLabel="Apagando…"
              groupLabel="Confirmar exclusão"
              tall
              onConfirm={remove}
            />
          </div>
        )}
      </div>
    </dialog>
  );
}
