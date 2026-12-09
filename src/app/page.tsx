import { redirect } from 'next/navigation';

// Sem tela de abertura: quem não estiver logado é levado ao login pelo proxy.
export default function Home() {
  redirect('/times');
}
