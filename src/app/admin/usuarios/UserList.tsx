import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { userCardLabel, userTeams } from '@/lib/admin-text';
import type { AdminUser } from './read';

/**
 * Cartões das pessoas: a lista da página e o resultado da busca. Sem hooks; recebe as linhas.
 * prefetch desligado: até 50 cartões aparecem de uma vez, e cada página carregada antes consultaria o banco de novo.
 * O e-mail quebra linha e nunca é cortado: o admin precisa distinguir duas pessoas com o mesmo nome.
 */
export function UserList({ rows }: { rows: AdminUser[] }) {
  return (
    <ul className="list cards">
      {rows.map((u) => (
        <li key={u.id}>
          <Link
            href={`/admin/usuarios/${u.id}`}
            prefetch={false}
            style={{ minHeight: 44 }}
            aria-label={userCardLabel({ name: u.name, email: u.email, teams: u.teams, admin: u.is_admin, blocked: u.blocked_at !== null })}
          >
            <div className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
              <Avatar src={u.avatar_url} name={u.name} />
              <div className="stack-xs" style={{ minWidth: 0 }}>
                <span style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{u.name}</span>
                <span className="muted" style={{ overflowWrap: 'anywhere' }}>
                  {u.email}
                </span>
              </div>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'nowrap', whiteSpace: 'nowrap', flexShrink: 0 }}>
              <span className="label muted num">{userTeams(u.teams)}</span>
              {u.is_admin && <span className="tag tag-dark">Admin</span>}
              {u.blocked_at !== null && <span className="tag tag-outline">Bloqueado</span>}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
