import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// Retorno do OAuth (Google) e da confirmação de email.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const raw = searchParams.get('next') ?? '/times';
  const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/times';

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(`${origin}/login?erro=${encodeURIComponent('Falha no login')}`);
}
