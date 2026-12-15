// Leitura de usuários do painel (ADM-01). Módulo de servidor comum, sem a diretiva de Server Actions: só páginas e
// actions que já passaram por requireAdmin() chamam estas funções. admin_users é a única leitura de e-mail do app (D-03).
import { PAGE_SIZE } from '@/lib/admin-text';
import type { createClient } from '@/lib/supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

export type AdminUser = {
  id: string;
  name: string;
  avatar_url: string | null;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  /** Quantos times a pessoa tem (como dona ou jogadora). */
  teams: number;
  /** Quantos desses ela é dona. */
  owner_of: number;
  is_admin: boolean;
  blocked_at: string | null;
};

export type UserList = { rows: AdminUser[]; total: number };

type Line = AdminUser & { total: number };

const strip = ({ total, ...user }: Line): AdminUser => {
  void total;
  return user;
};

/**
 * Uma página de usuários em ordem alfabética, com o total do filtro. Lança se a leitura falha: um erro nunca vira
 * "lista vazia". Uma página depois do fim não devolve linha nem total; aí o total vem de uma leitura da primeira.
 */
export async function readUsers(db: Db, { q, page }: { q: string; page: number }): Promise<UserList> {
  const search = q === '' ? null : q;
  const { data, error } = await db.rpc('admin_users', {
    p_search: search,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error || !Array.isArray(data)) throw new Error('admin: leitura falhou');
  const lines = data as Line[];
  if (lines.length > 0) return { rows: lines.map(strip), total: Number(lines[0].total) };
  if (page === 1) return { rows: [], total: 0 };

  const first = await db.rpc('admin_users', { p_search: search, p_limit: 1, p_offset: 0 });
  if (first.error || !Array.isArray(first.data)) throw new Error('admin: leitura falhou');
  const head = first.data as Line[];
  return { rows: [], total: head.length > 0 ? Number(head[0].total) : 0 };
}

/** Uma pessoa, ou null se ela não existe (mais). Lança se a leitura falha. */
export async function readUser(db: Db, id: string): Promise<AdminUser | null> {
  const { data, error } = await db.rpc('admin_users', { p_user: id, p_limit: 1 });
  if (error || !Array.isArray(data)) throw new Error('admin: leitura falhou');
  const line = (data as Line[])[0];
  return line ? strip(line) : null;
}
