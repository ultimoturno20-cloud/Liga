/** Inscripción online a una fecha: cálculos puros para la web y el Panel. */

export type SignupStatus = "registered" | "waitlist";
export type Signup = { player_id: string; display_name: string; status: SignupStatus; created_at: string };

export type RegistrationPayment = "venue" | "credits" | "transfer";
export type MyRegistration = {
  status: SignupStatus | "cancelled";
  payment: RegistrationPayment;
  paid: boolean;
  paid_amount: number;
  transfer_ref: string | null;
};

export function signupSummary(signups: Signup[], capacity: number | null) {
  const taken = signups.filter((s) => s.status === "registered").length;
  const waitlist = signups.filter((s) => s.status === "waitlist").length;
  const left = capacity === null ? null : Math.max(0, capacity - taken);
  return { taken, waitlist, left, full: left === 0 };
}

/** Lugar en la lista de espera (1 = el próximo en entrar), o null si no está esperando. */
export function waitlistPosition(signups: Signup[], playerId: string): number | null {
  const wl = signups.filter((s) => s.status === "waitlist");
  const i = wl.findIndex((s) => s.player_id === playerId);
  return i < 0 ? null : i + 1;
}

/** Texto corto del cupo: "12 de 24 lugares", "Cupo lleno · 3 en espera", "8 anotados". */
export function capacityLabel(signups: Signup[], capacity: number | null) {
  const s = signupSummary(signups, capacity);
  if (capacity === null) return `${s.taken} anotado${s.taken === 1 ? "" : "s"}`;
  if (s.full) return `Cupo lleno${s.waitlist ? ` · ${s.waitlist} en espera` : ""}`;
  return `${s.taken} de ${capacity} lugares · quedan ${s.left}`;
}

/** Estado de pago para mostrar. fee = precio de la fecha. */
export function paymentLabel(r: Pick<MyRegistration, "payment" | "paid" | "transfer_ref">, fee: number) {
  if (fee <= 0) return "Gratis";
  if (r.paid) return r.payment === "credits" ? "Pagada con créditos" : r.payment === "transfer" ? "Transferencia confirmada" : "Pagada";
  if (r.payment === "transfer") return "Transferencia a confirmar";
  return "Paga en el local";
}

/** Parsea el cupo y el precio que carga el organizador. Vacío = sin cupo / gratis. */
export function parseCapacity(v: string): number | null | { error: string } {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  if (!Number.isInteger(n) || n < 2 || n > 512) return { error: "El cupo tiene que ser un número entre 2 y 512." };
  return n;
}

export function parseFee(v: string): number | { error: string } {
  const t = v.replace(/[$.\s]/g, "").trim();
  if (!t) return 0;
  const n = Number(t);
  if (!Number.isInteger(n) || n < 0 || n > 10_000_000) return { error: "El precio tiene que ser un número de pesos sin centavos." };
  return n;
}
