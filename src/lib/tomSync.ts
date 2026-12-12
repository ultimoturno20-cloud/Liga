// Sincroniza una fecha con un .tdf de TOM que se sube varias veces durante el torneo.
// Compara lo que ya está en la base con el archivo y devuelve solo los cambios.
import type { Result } from "./swiss";

export interface DbMatch {
  id: string;
  table: number | null;
  p1: string;
  p2: string | null;
  result: Result | null;
  confirmed: boolean;
}
export interface FileMatch {
  table: number | null;
  p1: string;
  p2: string | null;
  result: Result | null;
  confirmed: boolean;
}
export interface RoundPlan {
  number: number;
  /** La ronda no existe en la base: hay que crearla (y avisar a los jugadores). */
  create: boolean;
  /** Los emparejamientos cambiaron en TOM: se borran y se cargan de nuevo. */
  replace: boolean;
  insert: FileMatch[];
  update: { id: string; table: number | null; result: Result | null; confirmed: boolean }[];
}

const key = (a: string, b: string | null) => (b === null ? `${a}|bye` : [a, b].sort().join("|"));
const flip = (r: Result | null): Result | null => (r === "p1" ? "p2" : r === "p2" ? "p1" : r);

/**
 * Para cada ronda del archivo decide si crearla, reemplazarla o solo actualizar resultados.
 * TOM manda: si el archivo trae un resultado, gana sobre la base. Si en TOM la partida
 * todavía no tiene resultado pero en la web ya se confirmó, se respeta lo de la web.
 */
export function planTomSync(db: Map<number, DbMatch[]>, file: Map<number, FileMatch[]>): RoundPlan[] {
  const plans: RoundPlan[] = [];
  for (const n of [...file.keys()].sort((a, b) => a - b)) {
    const fm = file.get(n)!;
    const dm = db.get(n);
    if (!dm) {
      plans.push({ number: n, create: true, replace: false, insert: fm, update: [] });
      continue;
    }
    const byKey = new Map(dm.map((m) => [key(m.p1, m.p2), m]));
    const same = dm.length === fm.length && fm.every((m) => byKey.has(key(m.p1, m.p2)));
    if (!same) {
      plans.push({ number: n, create: false, replace: true, insert: fm, update: [] });
      continue;
    }
    const update: RoundPlan["update"] = [];
    for (const m of fm) {
      const d = byKey.get(key(m.p1, m.p2))!;
      // Si TOM tiene a los jugadores al revés que la base, se da vuelta el resultado.
      const result = d.p1 === m.p1 ? m.result : flip(m.result);
      const next = m.result !== null || m.p2 === null ? { result, confirmed: m.confirmed } : { result: d.result, confirmed: d.confirmed };
      if (next.result !== d.result || next.confirmed !== d.confirmed || (m.table ?? null) !== d.table) {
        update.push({ id: d.id, table: m.table ?? null, ...next });
      }
    }
    plans.push({ number: n, create: false, replace: false, insert: [], update });
  }
  return plans;
}
