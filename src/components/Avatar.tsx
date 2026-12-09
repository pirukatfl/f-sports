/* eslint-disable @next/next/no-img-element */
export function Avatar({ src, name }: { src: string | null; name: string }) {
  if (src) return <img className="avatar" src={src} alt={name} width={32} height={32} />;
  return (
    <span className="avatar center" aria-label={name}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
