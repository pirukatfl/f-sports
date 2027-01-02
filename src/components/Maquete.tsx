/** A quadra de blocos da página inicial, parada (sem `three`), para as portas de entrada. `larga` troca a imagem no computador. */
export function Maquete({ larga = false }: { larga?: boolean }) {
  return (
    <picture>
      {larga && <source media="(min-width: 1024px)" srcSet="/inicio/quadra-larga.webp" />}
      <img className={larga ? 'maquete larga' : 'maquete'} src="/inicio/quadra-estreita.webp" alt="" />
    </picture>
  );
}
