// Portão do painel /admin (D-01). Só no servidor; nunca service role: quem decide é o banco (is_admin()).
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

/** true só quando o banco confirma que o usuário logado é admin. */
export async function isAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('is_admin');
  return !error && data === true;
}

/**
 * 404 para quem não é admin (UI-SPEC: não diz que a página existe) e devolve o cliente do Supabase.
 * Chamar no topo de toda página e de toda Server Action de /admin (Server Actions são POST públicos;
 * um layout.tsx sozinho não protege nada).
 */
export async function requireAdmin() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('is_admin');
  if (error || data !== true) notFound();
  return supabase;
}
