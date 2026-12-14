const TZ = "America/Argentina/Buenos_Aires";
export const money = (n: number) => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("es-AR");
export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("es-AR", { timeZone: TZ, weekday: "long", day: "numeric", month: "numeric" }) : "";
export const fmtDateShort = (iso: string | null) =>
  iso ? new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("es-AR", { timeZone: TZ, day: "numeric", month: "numeric", year: "numeric" }) : "";
export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-AR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const RESULT_LABEL = { p1: "Gana J1", p2: "Gana J2", tie: "Empate" } as const;
