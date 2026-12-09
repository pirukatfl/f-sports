/* eslint-disable @next/next/no-img-element */
export function Avatar({ src, name, size }: { src: string | null; name: string; size?: 'sm' }) {
  const cls = `avatar${size ? ` ${size}` : ''}`;
  if (src) return <img className={cls} src={src} alt={name} />;
  return (
    <span className={`${cls} center`} aria-label={name}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
