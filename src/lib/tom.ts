// Importador de archivos de TOM (Tournament Operations Manager).
// TOM guarda cada torneo como .tdf (XML). Pokémon no publica el formato,
// así que este parser es tolerante y hay que validarlo con archivos reales.
import { XMLParser } from "fast-xml-parser";
import type { Result } from "./swiss";

export interface TomPlayer {
  pokemonId: string;
  name: string;
}
export interface TomMatch {
  round: number;
  table: number | null;
  p1: string;
  p2: string | null;
  result: Result | null;
}
export interface TomTournament {
  name: string;
  sanctionId: string | null;
  players: TomPlayer[];
  matches: TomMatch[];
  rounds: number;
}

const arr = <T,>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);

// Códigos de resultado de TOM: 1 gana jugador 1, 2 gana jugador 2, 3 empate, 5 bye.
const OUTCOME: Record<string, Result | "bye" | null> = { "1": "p1", "2": "p2", "3": "tie", "5": "bye", "0": null };

export function parseTdf(xml: string): TomTournament {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", parseTagValue: false });
  const doc = parser.parse(xml);
  const t = doc.tournament;
  if (!t) throw new Error("El archivo no tiene la estructura de un torneo de TOM.");

  const players: TomPlayer[] = arr(t.players?.player).map((p: Record<string, string>) => ({
    pokemonId: String(p["@userid"] ?? "").trim(),
    name: [p.firstname, p.lastname].filter(Boolean).join(" ").trim(),
  }));
  if (!players.length) throw new Error("No se encontraron jugadores en el archivo.");

  const matches: TomMatch[] = [];
  let maxRound = 0;
  for (const pod of arr(t.pods?.pod)) {
    for (const round of arr(pod?.rounds?.round)) {
      const n = Number(round["@number"]);
      maxRound = Math.max(maxRound, n);
      for (const m of arr(round?.matches?.match)) {
        const outcome = OUTCOME[String(m["@outcome"] ?? "0")] ?? null;
        const p1 = m.player1?.["@userid"] ?? m.player?.["@userid"];
        const p2 = m.player2?.["@userid"] ?? null;
        if (!p1) continue;
        matches.push({
          round: n,
          table: m.tablenumber ? Number(m.tablenumber) : null,
          p1: String(p1),
          p2: outcome === "bye" || !p2 ? null : String(p2),
          result: outcome === "bye" ? null : outcome,
        });
      }
    }
  }
  return {
    name: String(t.data?.name ?? "Torneo de TOM"),
    sanctionId: t.data?.id ? String(t.data.id) : null,
    players,
    matches,
    rounds: maxRound,
  };
}
