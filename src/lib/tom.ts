// Importador de archivos de TOM (Tournament Operations Manager).
// TOM guarda cada torneo como .tdf (XML). Pokémon no publica el formato; este parser
// se validó contra archivos reales de TOM 1.74 (torneos de prueba publicados en GitHub).
import { XMLParser } from "fast-xml-parser";
import type { Result } from "./swiss";

export interface TomPlayer {
  pokemonId: string;
  name: string;
  /** Jugador que dejó el torneo (aparece en "dnf" en las posiciones de TOM). */
  dropped: boolean;
}
export interface TomMatch {
  round: number;
  table: number | null;
  p1: string;
  p2: string | null;
  /** null = bye o partida sin resultado cargado en TOM. */
  result: Result | null;
  /** Bye, o partida con resultado: se importa como confirmada. */
  confirmed: boolean;
}
export interface TomStanding {
  pokemonId: string;
  place: number;
  division: "Junior" | "Senior" | "Masters" | "Otra";
}
export interface TomTournament {
  name: string;
  sanctionId: string | null;
  players: TomPlayer[];
  matches: TomMatch[];
  rounds: number;
  /** Posiciones finales por división, si el torneo terminó en TOM. */
  standings: TomStanding[];
  /** Cosas a revisar antes o después de importar. */
  warnings: string[];
}

const arr = <T,>(x: T | T[] | undefined): T[] => (x === undefined || x === "" ? [] : Array.isArray(x) ? x : [x]);
type Node = Record<string, unknown> & { [k: `@${string}`]: string };

// Códigos de resultado vistos en archivos reales de TOM:
// 0 sin cargar, 1 gana jugador 1, 2 gana jugador 2, 3 empate, 5 bye.
const OUTCOME: Record<string, Result | "bye" | "pending"> = { "0": "pending", "1": "p1", "2": "p2", "3": "tie", "5": "bye" };
// Categoría de edad de TOM en las posiciones.
const DIVISION: Record<string, TomStanding["division"]> = { "0": "Junior", "1": "Senior", "2": "Masters" };

export function parseTdf(raw: string): TomTournament {
  const xml = raw.replace(/^﻿/, "");
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", parseTagValue: false, trimValues: true });
  let doc: { tournament?: Node };
  try {
    doc = parser.parse(xml);
  } catch {
    throw new Error("El archivo no es un .tdf válido.");
  }
  const t = doc.tournament as (Node & { data?: Node; players?: Node; pods?: Node; standings?: Node }) | undefined;
  if (!t || typeof t !== "object") throw new Error("El archivo no tiene la estructura de un torneo de TOM.");
  const warnings: string[] = [];

  // Posiciones: <standings><pod category="2" type="finished|dnf"><player id place/></pod></standings>
  const standings: TomStanding[] = [];
  const dropped = new Set<string>();
  for (const pod of arr(t.standings?.pod as Node | Node[])) {
    const division = DIVISION[String(pod["@category"])] ?? "Otra";
    for (const p of arr(pod.player as Node | Node[])) {
      const id = String(p["@id"] ?? "").trim();
      if (!id) continue;
      if (pod["@type"] === "dnf") dropped.add(id);
      else standings.push({ pokemonId: id, place: Number(p["@place"]) || 0, division });
    }
  }

  const players: TomPlayer[] = arr(t.players?.player as Node | Node[])
    .map((p) => {
      const id = String(p["@userid"] ?? "").trim();
      const name = [p.firstname, p.lastname].map((x) => String(x ?? "").trim()).filter(Boolean).join(" ");
      return { pokemonId: id, name: name || `Jugador ${id}`, dropped: dropped.has(id) };
    })
    .filter((p) => p.pokemonId);
  if (!players.length) throw new Error("No se encontraron jugadores en el archivo.");

  const matches: TomMatch[] = [];
  let maxRound = 0;
  let pending = 0;
  const unknown = new Set<string>();
  const roundTypes = new Set<string>();
  for (const pod of arr(t.pods?.pod as Node | Node[])) {
    for (const round of arr((pod.rounds as Node | undefined)?.round as Node | Node[])) {
      const n = Number(round["@number"]);
      if (!n) continue;
      if (round["@type"]) roundTypes.add(String(round["@type"]));
      maxRound = Math.max(maxRound, n);
      for (const m of arr((round.matches as Node | undefined)?.match as Node | Node[])) {
        const code = String(m["@outcome"] ?? "0");
        const outcome = OUTCOME[code];
        if (!outcome) unknown.add(code);
        const p1 = (m.player1 as Node | undefined)?.["@userid"] ?? (m.player as Node | undefined)?.["@userid"];
        const p2 = (m.player2 as Node | undefined)?.["@userid"] ?? null;
        if (!p1) continue;
        const isBye = outcome === "bye" || !p2;
        const result = isBye || !outcome || outcome === "pending" ? null : outcome;
        if (!isBye && !result) pending++;
        const table = Number(m.tablenumber);
        matches.push({
          round: n,
          table: table > 0 ? table : null,
          p1: String(p1),
          p2: isBye ? null : String(p2),
          result,
          confirmed: isBye || result !== null,
        });
      }
    }
  }

  if (pending) warnings.push(`${pending} partida${pending === 1 ? "" : "s"} sin resultado en TOM: quedan para confirmar en el panel.`);
  if (unknown.size) warnings.push(`Resultados con código desconocido (${[...unknown].join(", ")}): quedan para confirmar en el panel.`);
  if ([...roundTypes].some((x) => x !== "2")) warnings.push("El archivo tiene rondas que no son suizas (top cut). Se importan igual: revisalas.");
  const divisions = new Set(standings.map((s) => s.division));
  if (divisions.size > 1) warnings.push("TOM separa las posiciones por división de edad; la tabla de la liga junta a todos.");

  return {
    name: String(t.data?.name ?? "Torneo de TOM"),
    sanctionId: t.data?.id ? String(t.data.id) : null,
    players,
    matches,
    rounds: maxRound,
    standings,
    warnings,
  };
}
