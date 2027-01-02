import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/proxy';

export function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|sw.js|manifest.webmanifest|offline.html|icons/|mediapipe/|.*\\.(?:png|svg|ico|webp)$).*)'],
};
