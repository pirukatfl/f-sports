import { OG_SIZE, OG_TYPE, ogImage } from '@/lib/og';

export const alt = 'F-sports: a pelada organizada';
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default function Image() {
  return ogImage({ kicker: 'Sua pelada', title: 'Quem vai, quem paga e quem joga com quem', lines: ['Lista de presença, sorteio de times e pagamentos.'] });
}
