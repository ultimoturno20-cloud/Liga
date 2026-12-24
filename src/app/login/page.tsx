import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";
import { claimId } from "@/lib/claim";
import { createClient } from "@/lib/supabase/server";
import { isConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Entrar" };

/** Si viene de «¿Sos vos?», busca el nombre del perfil (solo si todavía no tiene cuenta). */
async function LoginContent({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const id = claimId((await searchParams).jugador);
  let claim: { id: string; name: string } | null = null;
  if (id) {
    const supabase = await createClient();
    const { data } = await supabase.from("players").select("id, display_name").eq("id", id).is("profile_id", null).maybeSingle();
    if (data) claim = { id: data.id, name: data.display_name };
  }
  return <LoginForm claim={claim} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="anim">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="hero-logo" src="/logo-full.jpg" alt="Logo de la liga Ultimo Turno" />
      {isConfigured ? (
        <Suspense>
          <LoginContent searchParams={searchParams} />
        </Suspense>
      ) : (
        <div className="login card">
          <h2>Falta configurar Supabase</h2>
          <p className="note">Cargá NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Ver README.</p>
        </div>
      )}
    </div>
  );
}
