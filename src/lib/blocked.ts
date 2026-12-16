// Conta bloqueada com a tela aberta (D-02). O proxy só olha GET; uma Server Action é POST. O banco já recusa tudo a
// essa conta, mas a recusa chegava como "só o dono pode" ou "verifique a conexão". Agora a action pergunta primeiro e,
// se a conta está bloqueada, manda para /bloqueado, que é para onde o proxy levaria num GET. Sem import de runtime:
// carregado direto pelo Node nos testes.

export const BLOCKED_PATH = '/bloqueado';

type Asker = { rpc: (fn: 'is_blocked') => PromiseLike<{ data: unknown; error: unknown }> };

/** true só com resposta certa e "bloqueada"; se a pergunta falha, a action segue e o banco recusa, como no proxy. */
export async function isBlockedNow(db: Asker): Promise<boolean> {
  const { data, error } = await db.rpc('is_blocked');
  return !error && data === true;
}
