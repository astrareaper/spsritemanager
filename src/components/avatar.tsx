/* eslint-disable @next/next/no-img-element -- Discord CDN avatars, tiny images */

export function Avatar({
  name,
  url,
  color,
  size = 32,
  dim = false,
  title,
}: {
  name: string;
  url: string | null;
  color: string;
  size?: number;
  dim?: boolean;
  title?: string;
}) {
  const style = {
    width: size,
    height: size,
    boxShadow: dim ? undefined : `0 0 0 2px ${color}`,
  };
  const base = `shrink-0 rounded-full transition ${dim ? "opacity-25 grayscale" : ""}`;

  if (url) {
    return <img src={url} alt={name} title={title ?? name} style={style} className={`${base} object-cover`} />;
  }
  return (
    <span
      title={title ?? name}
      style={{ ...style, background: color, fontSize: size * 0.45 }}
      className={`${base} flex items-center justify-center font-display text-night-950`}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
