import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getEventPayments, requireStaff } from "@/lib/data";
import { fmtDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { PaymentList } from "./PaymentList";

export default function PaymentsPage({ params }: PageProps<"/panel/fechas/[id]/pagos">) {
  return (
    <Suspense fallback={<p className="empty">Cargando pagos…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const { id } = await params;
  const supabase = await createClient();
  const { data: event } = await supabase.from("events").select("number, starts_at, status, entry_fee, leagues(name)").eq("id", id).maybeSingle();
  if (!event) notFound();
  const { rows, error } = await getEventPayments(id, event.status);
  const league = (event.leagues as unknown as { name: string } | null)?.name;
  return (
    <>
      <div className="hero" style={{ marginBottom: 14 }}>
        <div>
          <p className="note" style={{ margin: "0 0 6px" }}>
            <Link href={`/panel/fechas/${id}`}>← Fecha {event.number}</Link> · {league} · {fmtDate(event.starts_at)}
          </p>
          <h1>Pagos</h1>
        </div>
      </div>
      {error ? (
        <p className="err">No se pudieron leer los pagos: {error}</p>
      ) : event.entry_fee <= 0 ? (
        <p className="empty">
          Esta fecha figura como gratis.
          {event.status !== "finished" && <> Para controlar los pagos, <Link href={`/panel/fechas/${id}#inscripcion`}>cargá el precio de la entrada</Link>.</>}
        </p>
      ) : (
        <PaymentList eventId={id} fee={event.entry_fee} rows={rows} finished={event.status === "finished"} />
      )}
    </>
  );
}
