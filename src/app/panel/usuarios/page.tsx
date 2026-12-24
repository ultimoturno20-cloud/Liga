import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireStaff } from "@/lib/data";
import { getDuplicates } from "@/lib/duplicatesData";
import { money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { userTotals, type StaffUser } from "@/lib/users";
import { Duplicates } from "./Duplicates";
import { UserList } from "./UserList";

export const metadata: Metadata = { title: "Usuarios · Panel" };

export default function PanelUsuariosPage() {
  return (
    <Suspense fallback={<p className="empty">Cargando usuarios…</p>}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_users");
  const users = (data ?? []) as StaffUser[];
  const t = userTotals(users);
  const dup = await getDuplicates(supabase, users);
  return (
    <>
      <div className="hero">
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}><Link href="/panel">Panel</Link> · Usuarios</p>
          <h1>Usuarios y créditos</h1>
        </div>
      </div>
      <div className="lcards" style={{ marginTop: 0 }}>
        <section className="card"><p className="note" style={{ margin: 0 }}>Cuentas registradas</p><div className="big">{t.accounts}</div></section>
        <section className="card"><p className="note" style={{ margin: 0 }}>Jugadores sin cuenta</p><div className="big">{t.noAccount}</div><p className="note" style={{ margin: 0 }}>Importados de TOM o cargados a mano</p></section>
        <section className="card"><p className="note" style={{ margin: 0 }}>Créditos en circulación</p><div className="big">{money(t.credits)}</div><p className="note" style={{ margin: 0 }}>{t.withBalance} con saldo</p></section>
      </div>
      <Duplicates open={dup.open} dismissed={dup.dismissed} error={dup.error} />
      <section className="card">
        {error ? <p className="err">No se pudieron cargar los usuarios: {error.message}</p> : <UserList users={users} />}
      </section>
    </>
  );
}
