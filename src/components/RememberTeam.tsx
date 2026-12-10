'use client';

import { useEffect } from 'react';
import { LAST_TEAM_COOKIE } from '@/lib/nav';

/** Grava o último time aberto (o servidor não pode setar cookie ao renderizar). */
export function RememberTeam({ id }: { id: string }) {
  useEffect(() => {
    const secure = location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${LAST_TEAM_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; samesite=lax${secure}`;
  }, [id]);
  return null;
}
