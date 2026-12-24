import { describe, expect, it } from "vitest";
import { paymentRows, paymentTotals } from "./payments";

const player = (id: string, checked_in = true) => ({ id, display_name: id, checked_in });
const reg = (id: string, o: object = {}) => ({
  player_id: id, display_name: id, status: "registered" as const, payment: "venue" as const, paid: false, paid_amount: 0, transfer_ref: null, ...o,
});

describe("control de pagos", () => {
  it("junta a los de TOM con los anotados online, sin repetir", () => {
    const rows = paymentRows({
      started: true,
      players: [player("Zoe"), player("Ana"), player("Beto")],
      registrations: [reg("Ana", { paid: true, paid_amount: 6000 }), reg("Beto", { payment: "credits", paid: true, paid_amount: 6000 })],
      payments: [{ player_id: "Zoe", method: "transfer", amount: 6000 }],
    });
    expect(rows.map((r) => [r.display_name, r.method])).toEqual([["Ana", "cash"], ["Beto", "credits"], ["Zoe", "transfer"]]);
    expect(paymentTotals(rows, 6000)).toEqual({ cash: 6000, transfer: 6000, credits: 6000, collected: 12000, paid: 3, unpaid: 0, total: 3, missing: 0 });
  });

  it("el que se anotó y no vino no debe la entrada, pero cuenta si ya pagó", () => {
    const base = { players: [player("Ana")], registrations: [reg("Beto"), reg("Caro", { payment: "transfer", paid: true, paid_amount: 5000 })], payments: [] };
    expect(paymentRows({ ...base, started: false }).map((r) => r.display_name)).toEqual(["Ana", "Beto", "Caro"]);
    const rows = paymentRows({ ...base, started: true });
    expect(rows.map((r) => [r.display_name, r.arrived])).toEqual([["Ana", true], ["Caro", false]]);
    expect(paymentTotals(rows, 6000)).toMatchObject({ collected: 5000, missing: 6000, unpaid: 1 });
  });

  it("no lista bajas ni lista de espera, salvo que estén jugando", () => {
    const rows = paymentRows({
      started: false,
      players: [player("Dani")],
      registrations: [reg("Ana", { status: "cancelled", payment: "transfer", paid: true, paid_amount: 6000 }), reg("Beto", { status: "waitlist" }), reg("Dani", { status: "waitlist" })],
      payments: [],
    });
    expect(rows.map((r) => r.display_name)).toEqual(["Dani"]);
  });

  it("avisa las transferencias a confirmar", () => {
    const [r] = paymentRows({ started: false, players: [], registrations: [reg("Ana", { payment: "transfer", transfer_ref: "op 123" })], payments: [] });
    expect(r).toMatchObject({ method: null, transferNotice: true, transferRef: "op 123" });
  });

  it("si nadie hizo check-in, todos cuentan como presentes", () => {
    expect(paymentRows({ started: true, players: [player("Ana", false)], registrations: [], payments: [] })).toHaveLength(1);
    expect(paymentRows({ started: true, players: [player("Ana", false), player("Beto")], registrations: [], payments: [] }).map((r) => r.display_name)).toEqual(["Beto"]);
  });
});
