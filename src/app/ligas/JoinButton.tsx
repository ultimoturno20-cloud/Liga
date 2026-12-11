"use client";
import { useTransition } from "react";
import { toggleMembership } from "../actions";

export function JoinButton({ leagueId, joined }: { leagueId: string; joined: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      className={joined ? "" : "pri"}
      disabled={pending}
      onClick={() => start(() => toggleMembership(leagueId, !joined))}
    >
      {joined ? "Inscripto ✓ · darme de baja" : "Inscribirme"}
    </button>
  );
}
