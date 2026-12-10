'use client';

import { useFormStatus } from 'react-dom';

/** Botão de envio com estado pendente. Precisa estar dentro do <form>. */
export function SubmitButton({
  children,
  pendingText,
  className,
}: {
  children: React.ReactNode;
  pendingText: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      aria-disabled={pending}
      style={pending ? { opacity: 0.5, cursor: 'progress' } : undefined}
    >
      {pending ? pendingText : children}
    </button>
  );
}
