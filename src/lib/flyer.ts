// Datos del flyer de Instagram (formato historia) de una fecha. La fecha y la hora salen de la fecha creada en el Panel;
// el resto (costo, lugar, premios…) lo completa el organizador y viaja como parámetros de la URL de la imagen.

const TZ = "America/Argentina/Buenos_Aires";

export interface FlyerOptions {
  /** Cartel amarillo de arriba. Vacío = "¡ESTE <DÍA>!" según la fecha. */
  etiqueta: string;
  titulo: string;
  /** Texto del local o tienda que organiza junto a Último Turno. Vacío = sin "X". */
  junto: string;
  costo: string;
  lugar: string;
  proxies: boolean;
  premio1: string;
  premio2: string;
}

export const FLYER_DEFAULTS: FlyerOptions = {
  etiqueta: "",
  titulo: "LIGA POKÉMON TCG",
  junto: "",
  costo: "$6.000",
  lugar: "CHACO 21, CABALLITO",
  proxies: true,
  premio1: "1 PRIZE PACK",
  premio2: "¡PREMIO AL TOP 8!",
};

const MAX = { etiqueta: 24, titulo: 28, junto: 24, costo: 12, lugar: 40, premio1: 26, premio2: 26 } as const;
type TextKey = keyof typeof MAX;
const TEXT_KEYS = Object.keys(MAX) as TextKey[];

/** Lee las opciones desde los parámetros de la URL, con valores por defecto y largo máximo para que entren en el diseño. */
export function parseFlyerOptions(sp: URLSearchParams): FlyerOptions {
  const out: FlyerOptions = { ...FLYER_DEFAULTS };
  for (const k of TEXT_KEYS) {
    const v = sp.get(k);
    if (v !== null) out[k] = v.replace(/\s+/g, " ").trim().slice(0, MAX[k]);
  }
  const p = sp.get("proxies");
  if (p !== null) out.proxies = p === "1" || p === "si" || p === "true";
  return out;
}

export function flyerQuery(o: FlyerOptions): string {
  const sp = new URLSearchParams();
  for (const k of TEXT_KEYS) sp.set(k, o[k]);
  sp.set("proxies", o.proxies ? "1" : "0");
  return sp.toString();
}

export function flyerMaxLength(k: TextKey) {
  return MAX[k];
}

/** Día, día de la semana, mes y hora de la fecha, en hora de Argentina y en mayúsculas. */
export function flyerDate(iso: string) {
  const d = new Date(iso);
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleString("es-AR", { timeZone: TZ, ...o });
  return {
    day: part({ day: "numeric" }),
    weekday: part({ weekday: "long" }).toUpperCase(),
    month: part({ month: "long" }).toUpperCase(),
    time: part({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
  };
}

/** "¡ESTE VIERNES!", "¡ESTE SÁBADO!", "¡ESTE DOMINGO!"… */
export function defaultTag(weekday: string) {
  return `¡ESTE ${weekday}!`;
}
