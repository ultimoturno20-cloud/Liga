import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/data";
import { avatarUrl } from "@/lib/avatar";
import { AvatarPicker } from "./AvatarPicker";
import { ProfileForm } from "./ProfileForm";

export const metadata: Metadata = { title: "Editar perfil" };

export default function PerfilPage() {
  return (
    <Suspense fallback={<p className="empty">Cargando perfil…</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: profile }, { data: player }] = await Promise.all([
    supabase.from("profiles").select("display_name, birth_date").eq("id", user.id).single(),
    supabase.from("players").select("id, display_name, pokemon_id, tcg_live_user, avatar_path").eq("profile_id", user.id).maybeSingle(),
  ]);
  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>
            {player ? <Link href={`/jugadores/${player.id}`}>Tu perfil</Link> : "Tu perfil"} · Editar
          </p>
          <h1>Tus datos de jugador</h1>
        </div>
      </div>
      <section className="card" style={{ maxWidth: 640 }}>
        <h3>Foto de perfil</h3>
        <AvatarPicker userId={user.id} name={player?.display_name ?? user.name} url={avatarUrl(player?.avatar_path)} />
      </section>
      <section className="card" style={{ maxWidth: 640 }}>
        <ProfileForm
          initial={{
            name: player?.display_name ?? profile?.display_name ?? "",
            pokemonId: player?.pokemon_id ?? "",
            tcgLive: player?.tcg_live_user ?? "",
            birthDate: profile?.birth_date ?? "",
          }}
        />
      </section>
    </>
  );
}
