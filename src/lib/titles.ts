// Títulos que cada jugador puede mostrar debajo de su nombre.
// Los libres los elige cualquiera; el resto se desbloquea con una insignia (ver badges.ts).
// En la base solo se guarda el id: el texto se puede corregir acá sin tocar datos.

export interface Title {
  id: string;
  text: string;
  /** Insignia que lo desbloquea. Sin insignia, es libre. */
  badge?: string;
}

export const TITLES: Title[] = [
  // Libres
  { id: "dragones", text: "Domador de dragones" },
  { id: "fuego", text: "Entrenador de fuego" },
  { id: "agua", text: "Maestro del agua" },
  { id: "bosque", text: "Guardián del bosque" },
  { id: "rayos", text: "Cazador de rayos" },
  { id: "sombras", text: "Señor de las sombras" },
  { id: "psiquico", text: "Mente psíquica" },
  { id: "luchador", text: "Luchador incansable" },
  { id: "acero", text: "Corazón de acero" },
  { id: "hada", text: "Encanto de hada" },
  { id: "incoloro", text: "Fiel a lo incoloro" },
  { id: "shiny", text: "Cazador de shinies" },
  { id: "holos", text: "Coleccionista de holos" },
  { id: "sobres", text: "Abridor serial de sobres" },
  { id: "meta", text: "Lector del meta" },
  { id: "rogue", text: "Mazo rogue, sin miedo" },
  { id: "suerte", text: "Bendecido por la moneda" },
  { id: "mulligan", text: "Rey del mulligan" },
  { id: "premios", text: "Último premio, último turno" },
  { id: "novato", text: "Aprendiz con hambre" },
  { id: "viernes", text: "Vive para los viernes" },
  { id: "online", text: "Leyenda de TCG Live" },
  // Con insignia
  { id: "habitue", text: "Habitué del local", badge: "habitue" },
  { id: "veterano", text: "Veterano de mil batallas", badge: "veterano" },
  { id: "top8", text: "Siempre en el top", badge: "top8" },
  { id: "podio", text: "Visitante del podio", badge: "podio" },
  { id: "campeon", text: "Campeón del viernes", badge: "campeon" },
  { id: "leyenda", text: "Leyenda de la liga", badge: "bicampeon" },
  { id: "invicto", text: "Invicto", badge: "invicto" },
  { id: "imparable", text: "Imparable", badge: "racha" },
  { id: "fiel", text: "Fiel a su mazo", badge: "fiel" },
  { id: "alquimista", text: "Alquimista de mazos", badge: "brewer" },
  { id: "dos-mundos", text: "Entre dos mundos", badge: "doble" },
  { id: "fundador", text: "Fundador de Último Turno", badge: "fundador" },
];

const byId = new Map(TITLES.map((t) => [t.id, t]));

export const titleText = (id: string | null | undefined) => (id ? (byId.get(id)?.text ?? null) : null);

/** ¿Puede usarlo quien tiene estas insignias ganadas? */
export const titleUnlocked = (id: string, earned: Set<string>) => {
  const t = byId.get(id);
  return !!t && (!t.badge || earned.has(t.badge));
};
