import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckinForm } from "./CheckinForm";

export const metadata: Metadata = { title: "Check-in" };

export default function CheckinPage({ params, searchParams }: PageProps<"/checkin/[eventId]">) {
  return (
    <Suspense fallback={<p className="empty">Cargando…</p>}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { eventId } = await params;
  const sp = await searchParams;
  const code = typeof sp.code === "string" ? sp.code : "";
  return <CheckinForm eventId={eventId} code={code} />;
}
