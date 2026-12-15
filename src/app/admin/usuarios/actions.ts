'use server';

import { requireAdmin } from '@/lib/admin';
import { cleanSearch, parsePage } from '@/lib/admin-text';
import type { Found } from '../SearchBox';
import { readUsers, type UserList } from './read';

/**
 * Busca de usuários (D-12). O texto só viaja no corpo deste POST: nunca vai para o endereço, para um cookie, para o
 * armazenamento do navegador, nem para um log ou um erro. Devolve o texto já limpo, a página e a lista dela; null =
 * a leitura falhou (a tela mantém a lista anterior e o texto digitado).
 */
export async function searchUsers(form: FormData): Promise<Found<UserList> | null> {
  // Server Actions são endpoints POST públicos: requireAdmin() primeiro, fora do try (ele lança o 404).
  const supabase = await requireAdmin();
  const q = cleanSearch(form.get('q'));
  const page = parsePage(form.get('page'));
  try {
    return { q, page, list: await readUsers(supabase, { q, page }) };
  } catch {
    return null;
  }
}
