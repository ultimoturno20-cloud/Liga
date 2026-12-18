// Listas de mazos en el formato que exportan Pokémon TCG Live y Limitless:
//
//   Pokémon: 12
//   4 Dreepy TWM 128
//   Trainer: 36
//   4 Arven SVI 166
//   Energy: 12
//   7 Basic {D} Energy SVE 7
//
//   Total Cards: 60

export type DeckSection = "pokemon" | "trainer" | "energy";
export type DeckCard = { qty: number; name: string; set: string | null; number: string | null };
export type ParsedDeck = {
  sections: { kind: DeckSection; label: string; total: number; cards: DeckCard[] }[];
  total: number;
  /** Renglones que no se entendieron, tal como se pegaron. */
  unknown: string[];
};

const LABEL: Record<DeckSection, string> = { pokemon: "Pokémon", trainer: "Entrenadores", energy: "Energías" };
const EXPORT_LABEL: Record<DeckSection, string> = { pokemon: "Pokémon", trainer: "Trainer", energy: "Energy" };

const HEADER = /^(pok[eé]mon|trainers?|entrenadores?|energ(?:y|ies|[ií]as?))\s*(?:[:\-–]\s*(\d+))?\s*:?$/i;
const TOTAL = /^total\s*(?:cards|de cartas|cartas)?\s*[:\-]?\s*\d+$/i;
// "4 Dreepy TWM 128", "1 Pokégear 3.0 SVI 186", "2 Iono PAL 185", "1 Professor's Research PR-SV 122", "4 Nest Ball".
const CARD = /^(\d{1,2})x?\s+(.+?)(?:\s+([A-Z][A-Z0-9]{1,4}(?:-[A-Z0-9]{2,3})?)\s+([A-Z]{0,3}\d{1,4}[a-z]?))?$/;

function sectionOf(word: string): DeckSection {
  const w = word.toLowerCase();
  if (w.startsWith("pok")) return "pokemon";
  if (w.startsWith("energ")) return "energy";
  return "trainer";
}

export function parseDecklist(text: string): ParsedDeck {
  const cards: Record<DeckSection, DeckCard[]> = { pokemon: [], trainer: [], energy: [] };
  const unknown: string[] = [];
  let current: DeckSection | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (!line || TOTAL.test(line)) continue;
    const h = HEADER.exec(line);
    if (h) {
      current = sectionOf(h[1]);
      continue;
    }
    const c = CARD.exec(line);
    if (!c) {
      unknown.push(line);
      continue;
    }
    const card: DeckCard = { qty: Number(c[1]), name: c[2].trim(), set: c[3] ?? null, number: c[4] ?? null };
    const kind = current ?? (/\benergy\b|\benerg[ií]a\b/i.test(card.name) ? "energy" : "trainer");
    cards[kind].push(card);
  }
  const sections = (Object.keys(cards) as DeckSection[])
    .filter((k) => cards[k].length)
    .map((kind) => ({ kind, label: LABEL[kind], total: cards[kind].reduce((a, c) => a + c.qty, 0), cards: cards[kind] }));
  return { sections, total: sections.reduce((a, s) => a + s.total, 0), unknown };
}

/** Vuelve a escribir la lista prolija, con los totales bien contados, para importarla en Live o Limitless. */
export function formatDecklist(deck: ParsedDeck): string {
  const parts = deck.sections.map(
    (s) => `${EXPORT_LABEL[s.kind]}: ${s.total}\n` + s.cards.map((c) => [c.qty, c.name, c.set, c.number].filter(Boolean).join(" ")).join("\n"),
  );
  return parts.length ? `${parts.join("\n\n")}\n\nTotal Cards: ${deck.total}` : "";
}

/** Problemas a mostrar antes de guardar. No impiden guardar. */
export function deckWarnings(deck: ParsedDeck): string[] {
  const w: string[] = [];
  if (!deck.total) return ["No se encontró ninguna carta. Pegá la lista exportada desde TCG Live o Limitless."];
  if (deck.total !== 60) w.push(`Tiene ${deck.total} cartas, no 60.`);
  if (deck.unknown.length) w.push(`No se entendió: ${deck.unknown.slice(0, 3).join(" · ")}${deck.unknown.length > 3 ? "…" : ""}`);
  return w;
}

/** Nombre probable del mazo: el Pokémon ex/V con más copias, o el Pokémon con más copias. */
export function guessArchetype(deck: ParsedDeck): string {
  const pokes = deck.sections.find((s) => s.kind === "pokemon")?.cards ?? [];
  const merged = new Map<string, number>();
  for (const c of pokes) merged.set(c.name, (merged.get(c.name) ?? 0) + c.qty);
  const sorted = [...merged.entries()].sort((a, b) => b[1] - a[1]);
  const star = sorted.find(([n]) => /\b(ex|EX|GX|V|VMAX|VSTAR)$/.test(n));
  return (star ?? sorted[0])?.[0] ?? "";
}

/** Página de la carta en Limitless, si la lista trae el código de la expansión. */
export function limitlessUrl(c: DeckCard): string | null {
  return c.set && c.number ? `https://limitlesstcg.com/cards/${encodeURIComponent(c.set)}/${encodeURIComponent(c.number)}` : null;
}
