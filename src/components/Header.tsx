import Link from "next/link";
import { getCurrentUser } from "@/lib/data";
import { Avatar } from "./Avatar";
import { NavLinks } from "./NavLinks";

function Logo() {
  return (
    <Link className="logo" href="/ligas" aria-label="Ultimo Turno Liga, inicio">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="mk" src="/logo-mark.png" alt="" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="wmi" src="/logo-wordmark.png" alt="Ultimo Turno" />
      <span className="lg">Liga</span>
    </Link>
  );
}

export function HeaderFallback() {
  return (
    <header>
      <div className="wrap top">
        <Logo />
      </div>
    </header>
  );
}

export async function Header() {
  const user = await getCurrentUser();
  return (
    <header>
      <div className="wrap top">
        <Logo />
        {user ? (
          <div className="acct">
            <Avatar name={user.name} url={user.avatarUrl} size={36} />
            <span>
              {user.playerId ? <Link className="plink" href={`/jugadores/${user.playerId}`}><b>{user.name}</b></Link> : <b>{user.name}</b>}
              <br />
              {user.isStaff ? "Organizador" : "Jugador"} · <Link className="plink" href="/perfil">Mi cuenta</Link>
            </span>
            <form action="/auth/signout" method="post">
              <button>Salir</button>
            </form>
          </div>
        ) : (
          <div className="acct">
            <Link className="btn pri" href="/login">Entrar</Link>
          </div>
        )}
      </div>
      <div className="wrap">
        <NavLinks staff={!!user?.isStaff} loggedIn={!!user} />
      </div>
    </header>
  );
}
