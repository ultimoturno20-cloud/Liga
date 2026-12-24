/** Control de pagos de una fecha: junta a los que juegan con los anotados online. Cálculos puros. */
import type { RegistrationPayment } from "./registration";

export type PayMethod = "cash" | "transfer";
export type EntryMethod = PayMethod | "credits";

export type PaymentRow = {
  player_id: string;
  display_name: string;
  /** null = todavía no pagó */
  method: EntryMethod | null;
  amount: number;
  /** Está en la fecha (check-in o TOM). false = se anotó online y no llegó. */
  arrived: boolean;
  /** Avisó una transferencia que falta confirmar. */
  transferNotice: boolean;
  transferRef: string | null;
};

type PlayerIn = { id: string; display_name: string; checked_in: boolean };
type RegistrationIn = {
  player_id: string;
  display_name: string;
  status: "registered" | "waitlist" | "cancelled";
  payment: RegistrationPayment;
  paid: boolean;
  paid_amount: number;
  transfer_ref: string | null;
};
type PaymentIn = { player_id: string; method: PayMethod; amount: number };

/**
 * Lista de la fecha por orden alfabético. Antes de empezar incluye a los anotados online que
 * todavía no llegaron; una vez empezada, los que no vinieron solo aparecen si ya habían pagado.
 */
export function paymentRows(input: { started: boolean; players: PlayerIn[]; registrations: RegistrationIn[]; payments: PaymentIn[] }): PaymentRow[] {
  const regs = new Map(input.registrations.filter((r) => r.status !== "cancelled").map((r) => [r.player_id, r]));
  const pays = new Map(input.payments.map((p) => [p.player_id, p]));
  // Igual que al generar rondas: si nadie hizo check-in, se toma a todos como presentes.
  const anyCheckin = input.players.some((p) => p.checked_in);
  const people = new Map(input.players.map((p) => [p.id, { name: p.display_name, arrived: p.checked_in || !anyCheckin }]));
  for (const r of regs.values()) {
    if (!people.has(r.player_id) && r.status === "registered") people.set(r.player_id, { name: r.display_name, arrived: false });
  }
  const rows: PaymentRow[] = [];
  for (const [id, { name, arrived }] of people) {
    const reg = regs.get(id);
    const pay = pays.get(id);
    const method: EntryMethod | null = reg?.paid ? (reg.payment === "venue" ? "cash" : reg.payment) : (pay?.method ?? null);
    if (input.started && !arrived && !method) continue;
    rows.push({
      player_id: id,
      display_name: name,
      method,
      amount: reg?.paid ? reg.paid_amount : (pay?.amount ?? 0),
      arrived,
      transferNotice: !method && reg?.payment === "transfer",
      transferRef: reg?.transfer_ref ?? null,
    });
  }
  return rows.sort((a, b) => a.display_name.localeCompare(b.display_name, "es"));
}

/** Totales. `collected` es la plata cobrada (efectivo y transferencia); los créditos van aparte. */
export function paymentTotals(rows: PaymentRow[], fee: number) {
  const sum = (m: EntryMethod) => rows.filter((r) => r.method === m).reduce((a, r) => a + r.amount, 0);
  const cash = sum("cash");
  const transfer = sum("transfer");
  const paid = rows.filter((r) => r.method).length;
  const unpaid = rows.length - paid;
  return { cash, transfer, credits: sum("credits"), collected: cash + transfer, paid, unpaid, total: rows.length, missing: unpaid * fee };
}
