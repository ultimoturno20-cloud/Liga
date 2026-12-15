"use client";
import { useState } from "react";
import { createEvent } from "../../actions";

const TZ = "America/Argentina/Buenos_Aires";
const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const TIMES = Array.from({ length: 30 }, (_, i) => {
  const m = 9 * 60 + i * 30; // 09:00 a 23:30
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${m % 60 ? "30" : "00"}`;
});

/** Hoy en Argentina, como AAAA-MM-DD. */
const arToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
const addDays = (d: string, n: number) => {
  const t = new Date(d + "T12:00:00Z");
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
const weekday = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();
const pretty = (d: string) => `${DAYS[weekday(d)]} ${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const QUICK_TIMES = ["17:00", "18:00", "18:30", "19:00", "19:30", "20:00", "21:00"];

export function EventCreator({ leagueId, defaultCapacity, defaultFee }: { leagueId: string; defaultCapacity: number | null; defaultFee: number }) {
  const [today] = useState(arToday);
  const days = Array.from({ length: 21 }, (_, i) => addDays(today, i));
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("19:00");
  const [moreDays, setMoreDays] = useState(false);
  const shown = moreDays ? days : days.slice(0, 14);
  const outside = !days.includes(date);

  return (
    <form action={createEvent.bind(null, leagueId)} className="evform">
      <input type="hidden" name="starts_at" value={`${date}T${time}`} />
      <div>
        <span className="lbl">Día</span>
        <div className="days" role="group" aria-label="Día">
          {shown.map((d, i) => (
            <button key={d} type="button" aria-pressed={date === d} className={weekday(d) === 5 ? "fri" : ""} onClick={() => setDate(d)}>
              <small>{i === 0 ? "Hoy" : i === 1 ? "Mañana" : DAYS[weekday(d)].slice(0, 3)}</small>
              <b>{Number(d.slice(8))}</b>
              <small>{MONTHS[Number(d.slice(5, 7)) - 1]}</small>
            </button>
          ))}
        </div>
        <div className="chips" style={{ marginTop: 8 }}>
          {!moreDays && <button type="button" className="ghost" onClick={() => setMoreDays(true)}>Más días</button>}
          <label className="other">
            Otra fecha
            <input id="ev-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className={outside ? "on" : ""} />
          </label>
        </div>
      </div>
      <div>
        <span className="lbl">Hora</span>
        <div className="chips" role="group" aria-label="Hora">
          {QUICK_TIMES.map((t) => (
            <button key={t} type="button" aria-pressed={time === t} onClick={() => setTime(t)}>{t}</button>
          ))}
          <span className="note">Otra:</span>
          <select id="ev-time" aria-label="Otra hora" value={time} onChange={(e) => setTime(e.target.value)} className={QUICK_TIMES.includes(time) ? "" : "on"}>
            {TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
      </div>
      <div className="form">
        <label>Minutos por ronda<input id="round_minutes" name="round_minutes" type="number" min={10} defaultValue={50} /></label>
        <label>Cupo (vacío = sin límite)<input id="capacity" name="capacity" type="number" min={2} max={512} defaultValue={defaultCapacity ?? ""} /></label>
        <label>Entrada en $ (0 = gratis)<input id="entry_fee" name="entry_fee" type="number" min={0} step={100} defaultValue={defaultFee} /></label>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input type="checkbox" name="notify" defaultChecked style={{ width: "auto" }} /> Avisar a los jugadores al celular
      </label>
      <button className="pri">Crear fecha: {pretty(date)} a las {time}</button>
    </form>
  );
}
