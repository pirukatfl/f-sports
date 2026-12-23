import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Exclusão de dados', description: 'Como apagar seus dados do F-sports.' };

export default function DataDeletionPage() {
  return (
    <LegalPage
      title="Exclusão de dados"
      intro="Como apagar o que o F-sports guarda sobre você ou sobre o seu time."
      sections={[
        { title: 'Pelo próprio app', items: [
          'Fotos e vídeos: abra o item no álbum do time e toque em apagar. Quem enviou pode apagar o que enviou.',
          'Time: o dono pode apagar o time, com o elenco, os jogos, as notas e o álbum.',
          'Instagram do time: quando o recurso existir, desconectar apaga a chave de acesso. Também dá para remover o F-sports nas configurações do portfólio empresarial da Meta.',
        ] },
        { title: 'Apagar a sua conta', items: [
          'Peça pelo contato desta página, usando o e-mail da sua conta.',
          'Apagamos o perfil, a foto, a sua presença nos times, as notas, os votos e os avisos do aparelho. Times em que você é dono também são apagados: se quiser manter um, peça antes para passar o time a outra pessoa.',
          'Fotos que você enviou a um álbum continuam com o time. Apague antes as que não quiser deixar, ou peça junto com a conta.',
        ] },
      ]}
    />
  );
}
