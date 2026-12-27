import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Privacidade', description: 'O que o F-sports guarda e quem vê.' };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacidade"
      intro="O F-sports organiza times de pelada. Esta página diz o que o app guarda, quem vê e com quem os dados passam."
      sections={[
        { title: 'O que o app guarda', items: [
          'Da sua conta: e-mail, nome, foto de perfil e, se você escolher, o time do coração. Entrando com o Google, recebemos do Google o nome, o e-mail e a foto.',
          'Do time: elenco, posições, número, escalação, sorteios, jogos com data e local, presença, placar, hora de chegada, faltas e desistências em cima da hora (vistas só pela própria pessoa e por quem administra o time), quem fez cada gol e deu o passe, votos de MVP, a nota rápida depois do jogo e notas de habilidade.',
          'Dos pagamentos: só a marcação de quem pagou, os valores e a chave Pix que o time informar. O app não processa dinheiro.',
          'Do álbum: as fotos e os vídeos que o time enviar, com a legenda. As fotos são reduzidas e perdem os dados de local e de câmera antes do envio.',
          'Das conquistas: quando cada uma foi ganha, quem convidou quem entrou no time e, se você ligar a pausa de machucado, as datas dela (o motivo não é guardado e o time não vê).',
          'Do aparelho: se você permitir as notificações, o endereço que o navegador dá para receber notificações, e os lembretes que você mandou parar.',
          'De quem entra num jogo como convidado, sem conta: o nome digitado, se vai na linha ou no gol e, no aparelho, um código para poder desistir. Serve para montar a lista, o sorteio e a cobrança daquele jogo. O time vê o nome, que é apagado 90 dias depois do jogo.',
          'No sorteio sem conta, a lista de nomes não é gravada.',
        ] },
        { title: 'Quem vê', items: [
          'O elenco vê o nome, a foto, as médias e o álbum do próprio time. O álbum é privado.',
          'Nas notas dos colegas o time vê médias. Se o dono abrir as notas, ele e os administradores do time veem quem deu cada uma, e o app avisa isso antes de você avaliar.',
          'O voto de MVP é secreto para o time. A nota rápida também: cada um vê só a própria média, com 3 votos ou mais.',
          'O administrador do app vê os dados para cuidar do serviço, incluindo e-mails, quem deu cada nota, inclusive a nota rápida, e quem votou em quem.',
        ] },
        { title: 'Com quem os dados passam', items: [
          'Supabase guarda o banco de dados e os arquivos, e cuida do login. Vercel hospeda o site. Os e-mails da conta saem pelo Resend.',
          'Na busca do local do jogo, o texto digitado vai para o OpenStreetMap. Os avisos passam pelo serviço de notificações do seu navegador.',
          'Não vendemos dados e não usamos anúncios.',
        ] },
        { title: 'Instagram do time', items: [
          'Este recurso está em preparação. Quando o dono conectar a conta de Instagram do time, o app vai guardar o nome de usuário, o identificador da conta e uma chave de acesso cifrada, usada só para publicar o que alguém do time confirmar.',
          'Nada é publicado sem confirmação. Desconectar apaga a chave. O que já foi publicado continua no Instagram e se apaga por lá.',
        ] },
        { title: 'Por quanto tempo', items: [
          'Enquanto a conta ou o time existirem. Para apagar, veja a página de exclusão de dados. Pela LGPD, você também pode pedir acesso e correção dos seus dados.',
        ] },
      ]}
    />
  );
}
