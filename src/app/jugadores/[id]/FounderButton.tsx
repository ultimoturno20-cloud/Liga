"use client";
import { useTransition } from "react";
import { setFounder } from "@/app/panel/actions";

/** Solo para el organizador: da o quita la medalla de Fundador. */
export function FounderButton({ playerId, founder }: { playerId: string; founder: boolean }) {
  const [pending, start] = useTransition();
  return (
    <button
      className={founder ? "" : "pri"}
      disabled={pending}
      onClick={() => start(async () => void (await setFounder(playerId, !founder)))}
    >
      {pending ? "…" : founder ? "Quitar Fundador" : "🏅 Dar medalla de Fundador"}
    </button>
  );
}
