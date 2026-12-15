'use server';

import { requireAdmin } from '@/lib/admin';
import { cleanSearch } from '@/lib/admin-text';
import type { Found } from '../SearchBox';
import { readTeams, type TeamList } from './read';

/**
 * Busca de times (D-12): o texto viaja só no corpo do POST. Nunca vai para o endereço, para um log nem para uma
 * mensagem de erro. Server Actions são endpoints POST públicos: requireAdmin() vem primeiro.
 * null = a leitura falhou; a tela mantém a lista anterior e avisa.
 */
export async function searchTeams(form: FormData): Promise<Found<TeamList> | null> {
  const supabase = await requireAdmin();
  const q = cleanSearch(form.get('q'));
  try {
    return { q, page: 1, list: await readTeams(supabase, q) };
  } catch {
    return null;
  }
}
