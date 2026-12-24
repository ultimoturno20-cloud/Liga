import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/data";
import { avatarUrl } from "@/lib/avatar";
import { AvatarPicker } from "./AvatarPicker";
import { PasswordForm } from "./PasswordForm";
import { ProfileForm } from "./ProfileForm";
import { TitlePicker } from "./TitlePicker";
import { loadBadges } from "@/lib/playerBadges";
import { TITLES, titleUnlocked } from "@/lib/titles";

export const metadata: Metadata = { title: "Editar perfil" };

export default function PerfilPage({ searchParams }: PageProps<"/perfil">) {
  return (
    <Suspense fallback={<p className="empty">Cargando perfil…</p>}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function myPokemonId(supabase: Awaited<ReturnType<typeof createClient>>, userId: string): Promise<string> {
  const { data, error } = await supabase.rpc("my_pokemon_id");
  if (!error) return (data as string | null) ?? "";
  // Hasta que se aplique la migración private_player_id, la función no existe y la columna todavía se puede leer.
  const old = await supabase.from("players").select("pokemon_id").eq("profile_id", userId).maybeSingle();
  if (old.error) throw new Error("No pudimos leer tu Player ID");
  return (old.data?.pokemon_id as string | null) ?? "";
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const recovering = (await searchParams).clave === "nueva";
  const supabase = await createClient();
  const [{ data: profile }, { data: player }] = await Promise.all([
    supabase.from("profiles").select("display_name, birth_date").eq("id", user.id).single(),
    supabase.from("players").select("id, display_name, tcg_live_user, avatar_path, title, motto").eq("profile_id", user.id).maybeSingle(),
  ]);
  // Si no se puede leer el Player ID no se muestra el formulario: guardarlo vacío lo borraría.
  const pokemonId = await myPokemonId(supabase, user.id);
  const badges = player ? await loadBadges(supabase, player.id) : [];
  const earned = new Set(badges.filter((b) => b.earned).map((b) => b.id));
  const badgeName = new Map(badges.map((b) => [b.id, b.name]));
  const titles = TITLES.filter((t) => t.badge !== "fundador" || earned.has("fundador")).map((t) => ({
    id: t.id,
    text: t.text,
    color: t.color,
    unlocked: titleUnlocked(t.id, earned),
    lock: badgeName.get(t.badge) ?? t.badge,
  }));
  const passwordCard = (
    <section className="card" style={{ maxWidth: 640 }} id="clave">
      <h3>Contraseña</h3>
      <PasswordForm recovering={recovering} />
    </section>
  );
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
      {recovering && passwordCard}
      <section className="card" style={{ maxWidth: 640 }}>
        <h3>Foto de perfil</h3>
        <AvatarPicker userId={user.id} name={player?.display_name ?? user.name} url={avatarUrl(player?.avatar_path)} />
      </section>
      {player && (
        <section className="card" style={{ maxWidth: 640 }}>
          <h3>Tu título</h3>
          <TitlePicker title={player.title ?? null} motto={player.motto ?? null} options={titles} />
        </section>
      )}
      <section className="card" style={{ maxWidth: 640 }} id="nombre">
        <h3>Nombre y datos</h3>
        <ProfileForm
          initial={{
            name: player?.display_name ?? profile?.display_name ?? "",
            pokemonId: pokemonId,
            tcgLive: player?.tcg_live_user ?? "",
            birthDate: profile?.birth_date ?? "",
          }}
        />
      </section>
      {!recovering && passwordCard}
    </>
  );
}
