import type { League } from "@/lib/types";

export function LeagueForm({ league, action, submit }: { league?: League; action: (f: FormData) => Promise<void>; submit: string }) {
  const l = league;
  return (
    <form action={action} className="form">
      <label>Nombre<input id="name" name="name" required defaultValue={l?.name} /></label>
      <label>
        Tipo
        <select id="kind" name="kind" defaultValue={l?.kind ?? "local"}>
          <option value="local">Local (presencial)</option>
          <option value="live">Live (TCG Live)</option>
        </select>
      </label>
      <label>
        Estado
        <select id="status" name="status" defaultValue={l?.status ?? "upcoming"}>
          <option value="upcoming">Próxima</option>
          <option value="active">En curso</option>
          <option value="finished">Terminada</option>
        </select>
      </label>
      <label>Formato<input id="format" name="format" defaultValue={l?.format ?? "Estándar"} /></label>
      <label>Empieza<input id="starts_on" name="starts_on" type="date" defaultValue={l?.starts_on ?? ""} /></label>
      <label>Termina<input id="ends_on" name="ends_on" type="date" defaultValue={l?.ends_on ?? ""} /></label>
      <label>
        Partidas
        <select id="best_of" name="best_of" defaultValue={String(l?.best_of ?? 1)}>
          <option value="1">Mejor de 1</option>
          <option value="3">Mejor de 3</option>
        </select>
      </label>
      <label>
        Top cut
        <select id="top_cut" name="top_cut" defaultValue={String(l?.top_cut ?? 0)}>
          <option value="0">Sin top cut</option>
          <option value="4">Top 4</option>
          <option value="8">Top 8</option>
        </select>
      </label>
      <label>
        Rondas suizas (vacío = según TOM)
        <input id="rounds_override" name="rounds_override" type="number" min={1} max={12} defaultValue={l?.rounds_override ?? ""} />
      </label>
      <label>Cupo<input id="capacity" name="capacity" type="number" min={2} defaultValue={l?.capacity ?? ""} /></label>
      <label>
        Alias para pagar la inscripción
        <input id="payment_alias" name="payment_alias" placeholder="ultimoturno.mp" maxLength={60} defaultValue={l?.payment_alias ?? ""} />
      </label>
      <label>
        Puntos de temporada por puesto
        <input id="season_points" name="season_points" defaultValue={(l?.season_points ?? [25, 18, 15, 12, 10, 8, 6, 4]).join(", ")} />
      </label>
      <label>
        Puntos por asistir a cada fecha
        <input id="attendance_points" name="attendance_points" type="number" min={0} max={10} defaultValue={l?.attendance_points ?? 1} />
      </label>
      <label>
        Créditos por puesto ($), si la fecha no tiene montos propios
        <input id="credit_prizes" name="credit_prizes" placeholder="3000, 2000, 1500" defaultValue={(l?.credit_prizes ?? []).join(", ")} />
      </label>
      <label>
        Premios del top 8 de la temporada ($)
        <input id="season_prizes" name="season_prizes" placeholder="20000, 12000, 8000, 5000, 3000, 3000, 2000, 2000" defaultValue={(l?.season_prizes ?? []).join(", ")} />
      </label>
      <button className="pri">{submit}</button>
    </form>
  );
}
