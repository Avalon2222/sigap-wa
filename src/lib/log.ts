import { findProduct } from "../data/catalog.ts";
import { cityLabel } from "../data/store.ts";
import type { Conv, LogEntry, Order, Result, World } from "./types.ts";

/**
 * The owner's live feed: what the assistant, the payment system and the owner
 * did, in order. Each line is derived from what the shop engine answered, so the
 * feed can never claim something that did not happen.
 */

export function whoOf(conv: Conv): string | undefined {
  return conv.live ? undefined : conv.customer.name || conv.name;
}

export function logFromResults(results: Result[], conv: Conv, world: World, at: number): LogEntry[] {
  const base = { at, convId: conv.id, ...(whoOf(conv) ? { who: whoOf(conv) } : {}) };
  const entries: Omit<LogEntry, "id">[] = [];
  let answered = false;
  for (const result of results) {
    if (result.kind === "show" && result.ok && !answered) {
      const product = result.product ? findProduct(result.product) : undefined;
      const detail = product ? `${product.short}${result.variant ? ` ${result.variant}` : ""}` : (result.variant ?? "");
      entries.push({ ...base, kind: "answer", detail });
      answered = true;
    } else if (result.kind === "add" && result.ok) {
      entries.push({ ...base, kind: "cart", detail: `${result.qty}× ${findProduct(result.product)?.short ?? result.product} ${result.variant}` });
    } else if (result.kind === "shipping" && result.ok) {
      entries.push({ ...base, kind: "shipping", detail: cityLabel(result.city) });
    } else if (result.kind === "checkout" && result.ok) {
      const order = world.orders.find((o) => o.code === result.code);
      entries.push({ ...base, kind: "order", code: result.code, amount: order?.total ?? 0, ...(order ? { who: order.name } : {}) });
    } else if (result.kind === "handoff") {
      entries.push({ ...base, kind: "handoff", detail: result.reason });
    }
  }
  return entries.map((entry, index) => ({ ...entry, id: `${conv.id}-${at}-${index}` }));
}

/** A line for a step on an order: payment received, packed, shipped, cancelled or reminded. */
export function logForOrder(order: Order, kind: "paid" | "packed" | "shipped" | "cancelled" | "reminder", at: number): LogEntry {
  return { id: `${order.code}-${kind}-${at}`, at, kind, convId: order.convId, who: order.name, code: order.code, amount: order.total, ...(kind === "shipped" && order.resi ? { detail: order.resi } : {}) };
}

/** Newest first, capped so a long session does not grow without end. */
export function pushLog(log: LogEntry[], entries: LogEntry[], max = 60): LogEntry[] {
  if (!entries.length) return log;
  return [...entries.slice().reverse(), ...log].slice(0, max);
}
