import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC = ['/', '/login', '/auth', '/convite', '/j', '/sorteio', '/privacidade', '/termos', '/exclusao-de-dados', '/opengraph-image'];
// Só o endereço exato: /senha/nova é de quem tem sessão.
const PUBLIC_EXACT = ['/senha'];
const isPublic = (path: string) =>
  PUBLIC_EXACT.includes(path) || PUBLIC.some((p) => path === p || (p !== '/' && path.startsWith(p + '/')));

/** Renova o cookie de sessão do Supabase e protege as rotas privadas. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(toSet, headers) {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
        },
      },
    },
  );

  // Não coloque código entre createServerClient e getClaims.
  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;

  if (!data?.claims && !isPublic(path)) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', path);
    return NextResponse.redirect(url);
  }

  // Conta bloqueada (D-02): só muda a tela. Quem recusa é o banco; se a pergunta falhar, a página abre e o banco recusa.
  // Só GET (uma Server Action é POST), e nunca /login nem /auth: quem está bloqueado precisa poder sair.
  const under = (base: string) => path === base || path.startsWith(`${base}/`);
  if (data?.claims && request.method === 'GET' && !under('/login') && !under('/auth')) {
    const { data: blocked, error } = await supabase.rpc('is_blocked');
    // Só age com true ou false exatos. Bloqueado fora de /bloqueado vai para lá; livre em /bloqueado vai para /times.
    if (!error && (blocked === true || blocked === false) && blocked !== (path === '/bloqueado')) {
      const url = request.nextUrl.clone();
      url.pathname = blocked ? '/bloqueado' : '/times';
      url.search = '';
      const redirect = NextResponse.redirect(url);
      // O cookie renovado pela sessão vai junto, ou a pessoa seria deslogada.
      response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      return redirect;
    }
  }
  return response;
}
