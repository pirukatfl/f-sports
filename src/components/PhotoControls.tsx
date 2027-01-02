'use client';

import { useToast } from '@/components/Toaster';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Avatar } from '@/components/Avatar';
import { HeadPreview } from '@/components/HeadPreview';
import { FaceCropper } from '@/components/FaceCropper';
import { AVATAR_FILE, checkFile, loadImage, toAvatarBlob, type Look } from '@/lib/avatar-image';
import { detectFace } from '@/lib/face-detect';
import { cropAroundFace, type Crop, type FaceBox } from '@/lib/face-crop';
import { createClient } from '@/lib/supabase/client';

/** Alvo de toque de 44px (UI-SPEC, "Exceções" da escala de espaçamento). */
const TALL = { minHeight: 44 } as const;

type Props = {
  /** Dono da foto: o caminho no bucket é `${userId}/avatar`. Em /perfil é o próprio; no /admin, a pessoa que o admin edita. */
  userId: string;
  name: string;
  avatarUrl: string | null;
  /** Grava o endereço da foto no perfil, depois do envio. Server Action de quem usa (perfil ou admin). */
  save: () => Promise<{ ok: boolean }>;
  /** Apaga a foto (arquivo e endereço). Server Action de quem usa. */
  remove: () => Promise<{ ok: boolean }>;
  /** Textos de quem fala: "Sua foto de perfil" em /perfil, "Foto de {Nome}" no /admin. */
  copy: {
    /** Texto alternativo da foto. */
    alt: string;
    /** Pergunta da confirmação de remover. */
    question: string;
    /** Mensagem de sucesso depois de remover. */
    removed: string;
  };
  /** Texto de identidade renderizado no servidor (eyebrow, nome, linha de conexão). */
  children: React.ReactNode;
};

export function PhotoControls({ userId, name, avatarUrl, save, remove, copy, children }: Props) {
  const router = useRouter();
  // Foto escolhida e ainda não enviada: o boneco mostra como ela fica antes de gravar.
  const [pending, setPending] = useState<{ blob: Blob; url: string } | null>(null);
  const preview = pending?.url ?? null;
  // Foto recém-escolhida no ajuste do recorte, antes de virar `pending`.
  const [editing, setEditing] = useState<{ img: HTMLImageElement; crop: Crop; face: FaceBox | null } | null>(null);
  const [finding, setFinding] = useState(false);
  // Celular: além da galeria, oferece a câmera. No computador o `capture` não faz nada, então o botão nem aparece.
  const [touch, setTouch] = useState(false);
  useEffect(() => setTouch(window.matchMedia('(pointer: coarse)').matches), []);
  const [busy, setBusy] = useState<'idle' | 'upload' | 'remove'>('idle');
  const toast = useToast();

  const [confirming, setConfirming] = useState(false);
  const removeRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);

  const idle = busy === 'idle' && !finding;

  // Foco em "Manter foto" ao abrir a confirmação; volta para "Remover foto" ao cancelar.
  useEffect(() => {
    if (confirming) keepRef.current?.focus();
    else if (cancelled.current) {
      cancelled.current = false;
      removeRef.current?.focus();
    }
  }, [confirming]);

  async function onRemove() {
    setBusy('remove');
    try {
      const { ok } = await remove();
      if (!ok) {
        toast.error('Não foi possível remover a foto. Tente de novo.');
        return;
      }
      toast.success(copy.removed);
      router.refresh();
    } catch {
      toast.error('Não foi possível remover a foto. Tente de novo.');
    } finally {
      setConfirming(false);
      setBusy('idle');
    }
  }

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Zera o input para poder escolher o mesmo arquivo de novo.
    e.target.value = '';
    if (!file) return;

    const problem = checkFile(file);
    if (problem === 'tipo') {
      toast.warning('Formato não aceito. Escolha uma foto JPG, PNG ou WebP.');
      return;
    }
    if (problem === 'tamanho') {
      toast.warning('A foto passa de 5 MB. Escolha uma imagem menor.');
      return;
    }

    setFinding(true);
    try {
      const img = await loadImage(file);
      const face = await detectFace(img);
      setEditing((old) => {
        if (old) URL.revokeObjectURL(old.img.src);
        return { img, crop: cropAroundFace(img.naturalWidth, img.naturalHeight, face), face };
      });
    } catch {
      toast.warning('Não deu para ler essa imagem. Tente outra foto.');
    } finally {
      setFinding(false);
    }
  }

  function closeEditor() {
    if (editing) URL.revokeObjectURL(editing.img.src);
    setEditing(null);
  }

  async function confirmCrop(crop: Crop, look: Look) {
    if (!editing) return;
    try {
      const blob = await toAvatarBlob(editing.img, crop, look);
      if (pending) URL.revokeObjectURL(pending.url);
      setPending({ blob, url: URL.createObjectURL(blob) });
      closeEditor();
    } catch {
      toast.warning('Não deu para ler essa imagem. Tente outra foto.');
    }
  }

  function discard() {
    if (pending) URL.revokeObjectURL(pending.url);
    setPending(null);
  }

  async function upload() {
    if (!pending) return;
    const { blob } = pending;
    setBusy('upload');
    try {
      const { error } = await createClient()
        .storage.from('avatars')
        .upload(`${userId}/${AVATAR_FILE}`, blob, { upsert: true, contentType: blob.type, cacheControl: '3600' });
      const saved = error ? { ok: false } : await save();
      if (!saved.ok) {
        toast.error('Não foi possível enviar a foto. Verifique a conexão e tente de novo.');
        return;
      }
      toast.success('Foto atualizada.');
      discard();
      router.refresh();
    } catch {
      toast.error('Não foi possível enviar a foto. Verifique a conexão e tente de novo.');
    } finally {
      setBusy('idle');
    }
  }

  return (
    <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
      <div className="row" style={{ gap: 'var(--gm)', flexWrap: 'nowrap' }}>
        <Avatar size="lg" decorative={false} alt={copy.alt} src={preview ?? avatarUrl} name={name} />
        {children}
      </div>

      <div className="photo-tip stack-xs">
        <strong>Use uma foto do seu rosto, de frente.</strong>
        <span className="muted">Ela aparece na cabeça do seu boneco no campinho, nas escalações e nos sorteios. Foto de longe ou de corpo inteiro fica pequena demais.</span>
      </div>
      {editing && <FaceCropper img={editing.img} initial={editing.crop} face={editing.face} busy={false} onConfirm={confirmCrop} onCancel={closeEditor} />}
      {finding && <p role="status" className="muted">Procurando o seu rosto na foto…</p>}
      <div className="row" style={{ gap: 'var(--gm)', flexWrap: 'nowrap', alignItems: 'center' }}>
        <HeadPreview photo={preview ?? avatarUrl} />
        <div className="stack-xs" style={{ minWidth: 0 }}>
          <span className="label">{pending ? 'Assim você vai ficar' : 'Seu boneco'}</span>
          {pending ? (
            <>
              <span className="muted">Gostou? Se o rosto não aparece bem, escolha outra foto ou ajuste o recorte.</span>
              <div className="row">
                <button type="button" className="btn btn-sm btn-primary" style={TALL} disabled={!idle} onClick={upload}>
                  {busy === 'upload' ? 'Enviando…' : 'Usar esta foto'}
                </button>
                <button type="button" className="btn btn-sm" style={TALL} disabled={!idle} onClick={discard}>
                  Escolher outra
                </button>
              </div>
            </>
          ) : (
            <span className="muted">{avatarUrl ? 'É assim que a sua foto aparece na cabeça dele.' : 'Sem foto, ele aparece com o rosto desenhado.'}</span>
          )}
        </div>
      </div>

      {confirming ? (
        <div role="group" aria-label="Confirmar remoção da foto" className="stack-xs">
          <p>{copy.question}</p>
          <div className="row">
            <button type="button" className="btn btn-sm danger" style={TALL} disabled={!idle} onClick={onRemove}>
              {busy === 'remove' ? 'Removendo…' : 'Remover foto'}
            </button>
            <button
              ref={keepRef}
              type="button"
              className="btn btn-sm"
              style={TALL}
              disabled={!idle}
              onClick={() => {
                cancelled.current = true;
                setConfirming(false);
              }}
            >
              Manter foto
            </button>
          </div>
        </div>
      ) : (
        <div className="row">
          {touch && (
            <label className="btn btn-sm" style={TALL} aria-disabled={!idle}>
              Tirar foto agora
              <input type="file" accept="image/*" capture="user" className="sr-only" disabled={!idle} onChange={onPick} />
            </label>
          )}
          <label className="btn btn-sm" style={TALL} aria-disabled={!idle}>
            {touch ? 'Escolher da galeria' : avatarUrl || pending ? 'Trocar foto' : 'Enviar foto'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={!idle}
              onChange={onPick}
            />
          </label>
          {avatarUrl && (
            <button
              ref={removeRef}
              type="button"
              className="btn btn-sm danger"
              style={TALL}
              disabled={!idle}
              onClick={() => setConfirming(true)}
            >
              Remover foto
            </button>
          )}
        </div>
      )}
      <p className="muted">JPG, PNG ou WebP até 5 MB. Achamos o seu rosto e cortamos em quadrado; você ajusta se quiser.</p>
      <p role="status" aria-live="polite" className="muted">
        {busy === 'upload' ? 'Enviando foto…' : ''}
      </p>
    </div>
  );
}
