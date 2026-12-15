import { NextResponse, type NextRequest } from 'next/server';
import { INVITE_COOKIE } from '@/lib/invite-cookie';
import { createClient } from '@/lib/supabase/server';

/**
 * Volta do login de quem tocou em "Entrar para aceitar": entra no time sem pedir de novo. Só vale com o cookie
 * gravado naquele toque; um link para este endereço, sozinho, nunca coloca ninguém num time.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const go = (path: string) => {
    const res = NextResponse.redirect(new URL(path, request.nextUrl.origin));
    res.cookies.delete(INVITE_COOKIE);
    return res;
  };
  const invitePage = `/convite/${encodeURIComponent(token)}`;
  if (request.cookies.get(INVITE_COOKIE)?.value !== token) return go(invitePage);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('accept_invite', { invite: token });
  // Falhou (link vencido, sem sessão, rede): a página do convite explica e tem o botão.
  return go(error ? invitePage : `/times/${data}`);
}
