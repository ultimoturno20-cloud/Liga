import { fmtTime } from "./format";
import type { PushMessage } from "./push";
import type { Record } from "./swiss";

/** Textos de los avisos al celular (sin acceso a la base, para poder probarlos). */

/** "viernes 18/12" en hora de Argentina, igual en cualquier servidor. */
function dayLabel(iso: string) {
  const parts = new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long", day: "numeric", month: "numeric" }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")} ${get("day")}/${get("month")}`;
}

export function newEventNotice(e: { id: string; leagueId: string; leagueName: string; number: number; startsAt: string }): PushMessage {
  return {
    title: `Nueva fecha: ${e.leagueName}`,
    body: `Fecha ${e.number}, ${dayLabel(e.startsAt)} a las ${fmtTime(e.startsAt)}. ¡Te esperamos!`,
    url: `/ligas/${e.leagueId}`,
    tag: `fecha-${e.id}`,
  };
}

export function checkinNotice(e: { id: string; leagueId: string; leagueName: string; number: number }): PushMessage {
  return {
    title: `Check-in abierto: fecha ${e.number}`,
    body: `${e.leagueName}: ya podés hacer el check-in en el local.`,
    url: `/ligas/${e.leagueId}`,
    tag: `fecha-${e.id}`,
  };
}

const record = (r: Record) => `${r.wins}-${r.losses}-${r.ties}`;

/** Un aviso por jugador con su puesto, récord y los créditos que ganó. */
export function resultNotices(
  e: { id: string; leagueId: string; number: number },
  table: Record[],
  credits: Map<string, number>,
): Map<string, PushMessage> {
  const out = new Map<string, PushMessage>();
  const winner = table[0]?.name;
  table.forEach((r, i) => {
    const place = i + 1;
    const won = credits.get(r.id) ?? 0;
    const parts = [`Terminaste ${place}.º de ${table.length} con ${record(r)} (${r.points} pts).`];
    if (won > 0) parts.push(`Sumaste ${won} créditos.`);
    parts.push(place === 1 ? "¡Ganaste la fecha!" : `Ganó ${winner}.`);
    out.set(r.id, {
      title: place === 1 ? `🏆 Fecha ${e.number}: ¡campeón!` : `Fecha ${e.number} terminada · ${place}.º puesto`,
      body: parts.join(" "),
      url: `/ligas/${e.leagueId}/tabla`,
      tag: `resultado-${e.id}`,
    });
  });
  return out;
}
