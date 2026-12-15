import { describe, expect, it } from "vitest";
import { capacityLabel, parseCapacity, parseFee, paymentLabel, signupSummary, waitlistPosition, type Signup } from "./registration";

const s = (id: string, status: Signup["status"]): Signup => ({ player_id: id, display_name: id, status, created_at: "2026-12-15T00:00:00Z" });

describe("inscripción", () => {
  const list = [s("a", "registered"), s("b", "registered"), s("c", "waitlist"), s("d", "waitlist")];

  it("cuenta lugares y espera", () => {
    expect(signupSummary(list, 2)).toEqual({ taken: 2, waitlist: 2, left: 0, full: true });
    expect(signupSummary(list, 10)).toEqual({ taken: 2, waitlist: 2, left: 8, full: false });
    expect(signupSummary(list, null)).toEqual({ taken: 2, waitlist: 2, left: null, full: false });
  });

  it("arma el texto del cupo", () => {
    expect(capacityLabel(list, 2)).toBe("Cupo lleno · 2 en espera");
    expect(capacityLabel(list, 16)).toBe("2 de 16 lugares · quedan 14");
    expect(capacityLabel([s("a", "registered")], null)).toBe("1 anotado");
  });

  it("da el lugar en la lista de espera", () => {
    expect(waitlistPosition(list, "d")).toBe(2);
    expect(waitlistPosition(list, "a")).toBeNull();
  });

  it("describe el pago", () => {
    expect(paymentLabel({ payment: "venue", paid: false, transfer_ref: null }, 0)).toBe("Gratis");
    expect(paymentLabel({ payment: "credits", paid: true, transfer_ref: null }, 5000)).toBe("Pagada con créditos");
    expect(paymentLabel({ payment: "transfer", paid: false, transfer_ref: "x" }, 5000)).toBe("Transferencia a confirmar");
    expect(paymentLabel({ payment: "venue", paid: false, transfer_ref: null }, 5000)).toBe("Paga en el local");
  });

  it("valida cupo y precio", () => {
    expect(parseCapacity("")).toBeNull();
    expect(parseCapacity("24")).toBe(24);
    expect(parseCapacity("1")).toHaveProperty("error");
    expect(parseFee("$5.000")).toBe(5000);
    expect(parseFee("")).toBe(0);
    expect(parseFee("12,5")).toHaveProperty("error");
  });
});
