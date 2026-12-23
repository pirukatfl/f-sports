import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Termos de uso', description: 'As regras para usar o F-sports.' };

export default function TermsPage() {
  return (
    <LegalPage
      title="Termos de uso"
      intro="Ao usar o F-sports você concorda com estas regras."
      sections={[
        { title: 'Conta e times', items: [
          'A conta é pessoal. Quem cria um time é o dono e pode escolher administradores para o dia a dia.',
          'O convite por link dá entrada no time: compartilhe só com quem deve entrar.',
        ] },
        { title: 'O que você envia', items: [
          'Envie só fotos e vídeos seus ou que você pode usar, de quem concorda em aparecer.',
          'Nada ofensivo, ilegal ou que exponha outra pessoa. O administrador do app pode remover conteúdo e bloquear contas.',
          'Ao publicar no Instagram do time, quando o recurso existir, o time confirma que todos que aparecem concordam. As regras do Instagram também valem.',
        ] },
        { title: 'O serviço', items: [
          'O app é oferecido como está e pode mudar, ficar fora do ar ou acabar. Guarde uma cópia do que for importante.',
          'O F-sports não cobra nem recebe os pagamentos do time: só anota o que o time marcar.',
        ] },
      ]}
    />
  );
}
