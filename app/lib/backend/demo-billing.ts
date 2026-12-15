/**
 * Demo billing: the same plans, prices and term rules as the server
 * (convex/lib/billing.ts), with a simulated M-Pesa prompt that the "payer"
 * accepts a few seconds later. No money moves.
 */
import { useSyncExternalStore } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { fail } from "../../../convex/lib/auth";
import {
  maskPhone,
  mpesaPhone,
  nextTerm,
  PLAN_NAMES,
  PRICES,
} from "../../../convex/lib/billing";
import { demoRecords } from "./demo";
import type { BillingActions, BillingStatus } from "./types";

type State = {
  subscription: BillingStatus["subscription"];
  payments: BillingStatus["payments"];
};
let state: State = { subscription: null, payments: [] };
let n = 0;
let version = 0;
const listeners = new Set<() => void>();
const set = (next: State) => {
  state = next;
  version++;
  for (const l of listeners) l();
};

export const billingActions: BillingActions = {
  async pay({ plan, billing, phone }) {
    await new Promise((r) => setTimeout(r, 400));
    if (demoRecords().me.role !== "owner")
      fail("forbidden", "Needs the owner role.");
    const e164 =
      mpesaPhone(phone) ??
      fail(
        "invalid",
        "That is not an M-Pesa number. Enter a Safaricom mobile, for example 0712 345 678.",
      );
    if (state.payments.some((p) => p.status === "requested"))
      fail(
        "conflict",
        "A payment request is already waiting on a phone. Answer it, or wait for it to expire.",
      );
    const sub = state.subscription;
    if (sub && sub.termEnd > Date.now() && sub.plan !== plan)
      fail(
        "conflict",
        `Your ${PLAN_NAMES[sub.plan]} plan runs until the end of its term. Choose ${PLAN_NAMES[sub.plan]} to renew now; you can change plan when the term ends.`,
      );
    const id = `demo_payments_${++n}` as Id<"payments">;
    set({
      ...state,
      payments: [
        {
          id,
          plan,
          billing,
          amountKes: PRICES[plan][billing],
          phone: maskPhone(e164),
          status: "requested",
          receipt: undefined,
          resultDesc: undefined,
          simulated: true,
          at: Date.now(),
        },
        ...state.payments,
      ],
    });
    // The simulated payer enters their PIN.
    setTimeout(() => {
      const now = Date.now();
      const term = nextTerm(state.subscription, billing, now);
      set({
        subscription: {
          plan,
          billing,
          termEnd: term.termEnd,
          termStart:
            state.subscription && state.subscription.termEnd > now
              ? state.subscription.termStart
              : term.termStart,
        },
        payments: state.payments.map((p) =>
          p.id === id
            ? {
                ...p,
                status: "paid",
                receipt: `SIM${Math.random().toString(16).slice(2, 9).toUpperCase()}`,
                resultDesc: "Simulated payment",
              }
            : p,
        ),
      });
    }, 4000);
    return id;
  },
};

export function useDemoBilling(): BillingStatus {
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => version,
  );
  // As on the server: payments are for the owner's eyes only.
  const owner = demoRecords().me.role === "owner";
  return {
    available: true,
    simulated: true,
    subscription: state.subscription,
    payments: owner ? state.payments : [],
  };
}
