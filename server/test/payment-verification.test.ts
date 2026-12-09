import { describe, it, expect } from "vitest";
import { decide, parseAlert } from "@server/lib/verification.server";

const T = Date.parse("2026-12-10T10:00:00Z");
const order = (id: string, amount_paise: number, createdMinutes = 0) => ({
  id, amount_paise, status: "pending", order_reference: null, upi_id: "me@fam", paid_at: null, fampay_account_id: "acc1",
  created_at: new Date(T + createdMinutes * 60_000).toISOString(),
  expires_at: new Date(T + (createdMinutes + 15) * 60_000).toISOString(),
});
const alert = (text: string, minutes: number | null) => ({ ...parseAlert(text), received_at: minutes === null ? null : T + minutes * 60_000 });

describe("reading a FamPay alert email", () => {
  it("reads a real FamApp payment email: amount and UTR, and no order named", () => {
    const text = "You received ₹12.0 in your FamX account Hey Subrajit Debnath, You have successfully received ₹12.0 from GYANAM GOGOI Transaction ID : FMPIB7160861736 Date : 06:26 PM IST, 09 December 2026 Updated Balance : ₹637.6 UTR : 670979844444";
    expect(parseAlert(text)).toEqual({ order_id: null, amount_paise: 1200, txn_ref: "670979844444", received: true });
  });
  it("finds the order id, the rupee amount and the bank reference", () => {
    expect(parseAlert("Payment received for ord_9f8e7d6c of ₹249.50. UPI Ref No: 634512789012")).toEqual({ order_id: "ord_9f8e7d6c", amount_paise: 24950, txn_ref: "634512789012", received: false });
    expect(parseAlert("Rs. 1,250.00 received").amount_paise).toBe(125000);
    expect(parseAlert("Welcome to FamPay")).toEqual({ order_id: null, amount_paise: null, txn_ref: null, received: false });
  });
});

describe("what a verified alert email means for an account's open orders", () => {
  it("confirms the order the email names when the amount agrees and it arrived in time", () => {
    expect(decide(alert("Received ₹249.50 for ord_abc123", 2), [order("ord_abc123", 24950), order("ord_other", 100)])).toMatchObject({ kind: "paid", order: { id: "ord_abc123" } });
  });
  const fam = (rupees: string, utr = "UTR : 670979844444") => `You received ₹${rupees} in your FamX account You have successfully received ₹${rupees} from GYANAM GOGOI Transaction ID : FMPIB7160861736 Updated Balance : ₹637.6 ${utr}`;
  it("confirms the only open order of that exact amount from a real FamApp email", () => {
    expect(decide(alert(fam("249.5"), 3), [order("ord_a", 24950), order("ord_b", 10000)])).toMatchObject({ kind: "paid", order: { id: "ord_a" } });
  });
  it("never picks between two open orders of the same amount", () => {
    expect(decide(alert(fam("100.0"), 3), [order("ord_a", 10000), order("ord_b", 10000, 1)])).toEqual({ kind: "review", reason: "ambiguous_amount" });
  });
  it("keeps a payment with no order of that amount for review", () => {
    expect(decide(alert(fam("12.0"), 3), [order("ord_a", 10000)])).toEqual({ kind: "review", reason: "no_matching_order" });
    expect(decide(alert(fam("12.0"), 3), [])).toEqual({ kind: "review", reason: "no_matching_order" });
  });
  it("does not confirm from an email without a UTR or transaction ID", () => {
    expect(decide(alert("You received ₹100.0 in your FamX account", 3), [order("ord_a", 10000)])).toEqual({ kind: "review", reason: "no_transaction_reference" });
  });
  it("does not confirm from an email that is not about money received", () => {
    expect(decide(alert("You paid ₹100.0 to RAVI UTR : 670979844444", 3), [order("ord_a", 10000)])).toEqual({ kind: "review", reason: "not_a_receipt" });
  });
  it("does not match money that arrived before the order existed", () => {
    expect(decide(alert(fam("100.0"), -10), [order("ord_a", 10000)])).toEqual({ kind: "review", reason: "no_matching_order" });
  });
  it("flags money for an expired order as late, and pays the newer open order of that amount instead of the expired one", () => {
    expect(decide(alert(fam("100.0"), 30), [order("ord_a", 10000)])).toMatchObject({ kind: "late", order: { id: "ord_a" } });
    expect(decide(alert(fam("100.0"), 30), [order("ord_a", 10000), order("ord_b", 10000, 25)])).toMatchObject({ kind: "paid", order: { id: "ord_b" } });
    expect(decide(alert(fam("100.0"), 300), [order("ord_a", 10000)])).toEqual({ kind: "review", reason: "no_matching_order" });
  });
  it("sends a wrong amount to review", () => {
    expect(decide(alert("Received ₹99 for ord_a", 3), [order("ord_a", 10000)])).toEqual({ kind: "review", reason: "amount_mismatch" });
  });
  it("sends an order of another account (not in this account's list) to review", () => {
    expect(decide(alert("Received ₹100 for ord_elsewhere", 3), [order("ord_a", 10000)])).toEqual({ kind: "review", reason: "unknown_order" });
  });
  it("marks money that arrived after the order expired as late, not paid", () => {
    expect(decide(alert("Received ₹100 for ord_a", 30), [order("ord_a", 10000)])).toMatchObject({ kind: "late", order: { id: "ord_a" } });
  });
  it("sends an email older than the order to review", () => {
    expect(decide(alert("Received ₹100 for ord_a", -10), [order("ord_a", 10000)])).toEqual({ kind: "review", reason: "before_order" });
  });
  it("needs the email's arrival time", () => {
    expect(decide(alert("Received ₹100 for ord_a", null), [order("ord_a", 10000)])).toEqual({ kind: "review", reason: "no_arrival_time" });
  });
});
