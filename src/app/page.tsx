import { redirect } from 'next/navigation';

// Sem tela de abertura: quem não estiver logado é levado ao login pelo proxy.
export default function Home() {
  // ?auto=1: com um time só, a lista é pulada.
  redirect('/times?auto=1');
}
