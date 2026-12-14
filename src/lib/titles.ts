// Lo que cada jugador muestra debajo de su nombre: una frase libre que escribe cada uno,
// o un título especial con color que se desbloquea con una insignia (ver badges.ts).
// En la base solo se guarda el id: el texto se puede corregir acá sin tocar datos.

export type TitleColor = "bronce" | "plata" | "oro" | "fuego" | "rayo" | "agua" | "planta" | "psiquico" | "leyenda" | "fundador";

export interface Title {
  id: string;
  text: string;
  /** Insignia que lo desbloquea. */
  badge: string;
  color: TitleColor;
}

/** Títulos especiales, con color propio. Cada jugador puede escribir además su frase libre. */
export const TITLES: Title[] = [
  { id: "habitue", text: "Habitué del local", badge: "habitue", color: "bronce" },
  { id: "veterano", text: "Veterano de mil batallas", badge: "veterano", color: "plata" },
  { id: "top8", text: "Siempre en el top", badge: "top8", color: "planta" },
  { id: "podio", text: "Visitante del podio", badge: "podio", color: "agua" },
  { id: "campeon", text: "Campeón del viernes", badge: "campeon", color: "oro" },
  { id: "leyenda", text: "Leyenda de la liga", badge: "bicampeon", color: "leyenda" },
  { id: "invicto", text: "Invicto", badge: "invicto", color: "fuego" },
  { id: "imparable", text: "Imparable", badge: "racha", color: "rayo" },
  { id: "fiel", text: "Fiel a su mazo", badge: "fiel", color: "agua" },
  { id: "alquimista", text: "Alquimista de mazos", badge: "brewer", color: "psiquico" },
  { id: "dos-mundos", text: "Entre dos mundos", badge: "doble", color: "psiquico" },
  { id: "fundador", text: "Fundador de Último Turno", badge: "fundador", color: "fundador" },
];

/** Ejemplos para la frase libre. */
export const MOTTO_EXAMPLES = ["Domador de dragones", "Cazador de shinies", "Rey del mulligan", "Bendecido por la moneda"];
export const MOTTO_MAX = 40;

/** Limpia la frase libre: una línea, sin links, hasta 40 caracteres. Devuelve null si queda vacía. */
export function cleanMotto(raw: string): { motto: string | null } | { error: string } {
  const m = raw.replace(/\s+/g, " ").trim();
  if (!m) return { motto: null };
  if ([...m].length > MOTTO_MAX) return { error: `La frase puede tener hasta ${MOTTO_MAX} caracteres.` };
  if (/https?:|www\.|\.(com|net|ar|gg|io)\b/i.test(m)) return { error: "La frase no puede tener links." };
  return { motto: m };
}

const byId = new Map(TITLES.map((t) => [t.id, t]));

export const titleText = (id: string | null | undefined) => (id ? (byId.get(id)?.text ?? null) : null);

/** Lo que se muestra debajo del nombre: el título especial si eligió uno, si no su frase. */
export function shownTitle(p: { title?: string | null; motto?: string | null }): { text: string; color: TitleColor | null } | null {
  const t = p.title ? byId.get(p.title) : undefined;
  if (t) return { text: t.text, color: t.color };
  return p.motto ? { text: p.motto, color: null } : null;
}

/** ¿Puede usarlo quien tiene estas insignias ganadas? */
export const titleUnlocked = (id: string, earned: Set<string>) => {
  const t = byId.get(id);
  return !!t && earned.has(t.badge);
};
