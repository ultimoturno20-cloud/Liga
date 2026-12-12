/** Foto del jugador o, si no tiene, la inicial de su nombre. */
export function Avatar({ name, url, size = 36, className = "" }: { name: string; url: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={`avatar ${className}`} src={url} alt="" width={size} height={size} style={style} />;
  }
  return (
    <span className={`avatar ${className}`} style={style} aria-hidden="true">
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </span>
  );
}
