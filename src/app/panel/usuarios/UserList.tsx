"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { fmtDateShort, money } from "@/lib/format";
import { filterUsers, ROLE_LABEL, type StaffUser, type UserFilter, type UserSort } from "@/lib/users";

export function UserList({ users }: { users: StaffUser[] }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<UserFilter>("todos");
  const [sort, setSort] = useState<UserSort>("nombre");
  const rows = useMemo(() => filterUsers(users, q, filter, sort), [users, q, filter, sort]);
  return (
    <>
      <div className="form" style={{ marginBottom: 14 }}>
        <label>Buscar<input type="search" placeholder="Nombre, email, Player ID…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <label>
          Mostrar
          <select value={filter} onChange={(e) => setFilter(e.target.value as UserFilter)}>
            <option value="todos">Todos</option>
            <option value="cuenta">Con cuenta</option>
            <option value="sin-cuenta">Sin cuenta</option>
            <option value="con-saldo">Con créditos</option>
          </select>
        </label>
        <label>
          Ordenar por
          <select value={sort} onChange={(e) => setSort(e.target.value as UserSort)}>
            <option value="nombre">Nombre</option>
            <option value="saldo">Saldo</option>
            <option value="fechas">Fechas jugadas</option>
            <option value="alta">Más nuevos</option>
          </select>
        </label>
      </div>
      <p className="note">{rows.length} de {users.length}</p>
      {rows.length ? (
        <table className="stack">
          <thead>
            <tr><th>Jugador</th><th>Email</th><th>Player ID</th><th>Alta</th><th className="n">Fechas</th><th className="n">Saldo</th></tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.player_id ?? u.profile_id}>
                <td data-l="Jugador">
                  {u.player_id ? <Link href={`/panel/usuarios/${u.player_id}`}><b>{u.display_name}</b></Link> : <b>{u.display_name}</b>}
                  {" "}
                  {!u.profile_id ? <span className="pill">Sin cuenta</span> : u.role && u.role !== "player" ? <span className="pill wait">{ROLE_LABEL[u.role]}</span> : null}
                </td>
                <td data-l="Email">{u.email ?? ""}</td>
                <td data-l="Player ID">{u.pokemon_id ?? ""}</td>
                <td data-l="Alta">{fmtDateShort(u.registered_at)}</td>
                <td data-l="Fechas" className="n">{u.events_played}</td>
                <td data-l="Saldo" className="n"><b style={{ color: u.balance < 0 ? "var(--red)" : undefined }}>{money(u.balance)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="empty">No hay usuarios que coincidan.</p>}
    </>
  );
}
