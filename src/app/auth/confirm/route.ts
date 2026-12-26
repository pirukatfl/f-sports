import { NextResponse, type NextRequest } from 'next/server';
import { RECOVERY_COOKIE, RECOVERY_SECONDS } from '@/lib/password';
import { createClient } from '@/lib/supabase/server';

/**
 * Link do e-mail de senha nova. Usa token_hash em vez do código do /auth/callback: o e-mail costuma abrir em outro
 * navegador do celular, onde o código não funciona. Só aceita recuperação e sempre leva a /senha/nova.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const token_hash = searchParams.get('token_hash');
  if (token_hash && searchParams.get('type') === 'recovery') {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash });
    if (!error && data.user) {
      const response = NextResponse.redirect(`${origin}/senha/nova`);
      response.cookies.set(RECOVERY_COOKIE, data.user.id, {
        path: '/senha', maxAge: RECOVERY_SECONDS, httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
      });
      return response;
    }
  }
  return NextResponse.redirect(`${origin}/senha?erro=link-senha`);
}
