'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Avatar } from '@/components/Avatar';
import { AVATAR_FILE, checkFile, toAvatarBlob } from '@/lib/avatar-image';
import { createClient } from '@/lib/supabase/client';

/** Alvo de toque de 44px (UI-SPEC, "Exceções" da escala de espaçamento). */
const TALL = { minHeight: 44 } as const;

type Message = { kind: 'ok' | 'erro'; text: string } | null;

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
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<'idle' | 'upload' | 'remove'>('idle');
  const [message, setMessage] = useState<Message>(null);

  const [confirming, setConfirming] = useState(false);
  const removeRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);

  const idle = busy === 'idle';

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
    setMessage(null);
    try {
      const { ok } = await remove();
      if (!ok) {
        setMessage({ kind: 'erro', text: 'Não foi possível remover a foto. Tente de novo.' });
        return;
      }
      setMessage({ kind: 'ok', text: copy.removed });
      router.refresh();
    } catch {
      setMessage({ kind: 'erro', text: 'Não foi possível remover a foto. Tente de novo.' });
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
    setMessage(null);

    const problem = checkFile(file);
    if (problem === 'tipo') {
      setMessage({ kind: 'erro', text: 'Formato não aceito. Escolha uma foto JPG, PNG ou WebP.' });
      return;
    }
    if (problem === 'tamanho') {
      setMessage({ kind: 'erro', text: 'A foto passa de 5 MB. Escolha uma imagem menor.' });
      return;
    }

    let blob: Blob;
    try {
      blob = await toAvatarBlob(file);
    } catch {
      setMessage({ kind: 'erro', text: 'Não deu para ler essa imagem. Tente outra foto.' });
      return;
    }

    const previewUrl = URL.createObjectURL(blob);
    setPreview(previewUrl);
    setBusy('upload');
    try {
      const { error } = await createClient()
        .storage.from('avatars')
        .upload(`${userId}/${AVATAR_FILE}`, blob, { upsert: true, contentType: blob.type, cacheControl: '3600' });
      const saved = error ? { ok: false } : await save();
      if (!saved.ok) {
        setMessage({ kind: 'erro', text: 'Não foi possível enviar a foto. Verifique a conexão e tente de novo.' });
        return;
      }
      setMessage({ kind: 'ok', text: 'Foto atualizada.' });
      router.refresh();
    } catch {
      setMessage({ kind: 'erro', text: 'Não foi possível enviar a foto. Verifique a conexão e tente de novo.' });
    } finally {
      URL.revokeObjectURL(previewUrl);
      setPreview(null);
      setBusy('idle');
    }
  }

  return (
    <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
      <div className="row" style={{ gap: 'var(--gm)', flexWrap: 'nowrap' }}>
        <Avatar size="lg" decorative={false} alt={copy.alt} src={preview ?? avatarUrl} name={name} />
        {children}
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
          <label className="btn btn-sm" style={TALL} aria-disabled={!idle}>
            {busy === 'upload' ? 'Enviando…' : avatarUrl ? 'Trocar foto' : 'Enviar foto'}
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
      <p className="muted">JPG, PNG ou WebP até 5 MB. A foto é cortada em quadrado.</p>
      <p role="status" aria-live="polite" className="muted">
        {busy === 'upload' ? 'Enviando foto…' : ''}
      </p>
      {message &&
        (message.kind === 'erro' ? (
          <p className="alert" role="alert">{message.text}</p>
        ) : (
          <p className="alert ok" role="status">{message.text}</p>
        ))}
    </div>
  );
}
