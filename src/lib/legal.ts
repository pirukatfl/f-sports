// Quem responde pelo F-sports, para as páginas de privacidade, termos e exclusão de dados (fase 11).
// Preencher com o nome e o e-mail que o responsável escolher publicar. Enquanto faltarem, as páginas dizem que são
// rascunho e o login não aponta para elas.
export const LEGAL: { name: string | null; email: string | null } = { name: null, email: null };
export const legalReady = () => Boolean(LEGAL.name && LEGAL.email);
export const LEGAL_DATE = '23 de dezembro de 2026';
export const LEGAL_PAGES = [
  { href: '/privacidade', label: 'Privacidade' },
  { href: '/termos', label: 'Termos' },
  { href: '/exclusao-de-dados', label: 'Exclusão de dados' },
] as const;
