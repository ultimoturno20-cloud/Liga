import { shownTitle } from "@/lib/titles";

/** Título especial (con color) o frase libre del jugador, debajo de su nombre. */
export function PlayerTitle({ title, motto, small }: { title?: string | null; motto?: string | null; small?: boolean }) {
  const t = shownTitle({ title, motto });
  if (!t) return null;
  return <span className={`ptitle ${small ? "sm" : ""} ${t.color ? `tc tc-${t.color}` : "free"}`}>{t.text}</span>;
}
