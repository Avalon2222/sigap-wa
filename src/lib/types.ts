import type { Payment, Settings, ZoneId } from "../data/store.ts";

export type Lang = "id" | "en";

export type Stock = Record<string, Record<string, number>>;

export type Line = { product: string; variant: string; qty: number };

export type PricedLine = Line & { price: number };

export type Customer = { name?: string; city?: string; address?: string };

/** Where a conversation is in the ordering flow. */
export type Stage = "browse" | "name" | "address" | "payment" | "awaiting";

export type OrderStatus = "awaiting" | "paid" | "packed" | "shipped" | "cancelled";

export type Quote = {
  subtotal: number;
  discount: number;
  shipping: number;
  /** Shipping that would have been charged without the free-shipping promo. */
  shippingFull: number;
  weightKg: number;
  total: number;
  pieces: number;
};

export type Order = {
  code: string;
  convId: string;
  name: string;
  city: string;
  zone: ZoneId;
  address: string;
  lines: PricedLine[];
  quote: Quote;
  /** Added to a transfer so the payment can be matched; 0 for QRIS and COD. */
  uniqueCode: number;
  total: number;
  payment: Payment;
  status: OrderStatus;
  createdAt: number;
  paidAt?: number;
  packedAt?: number;
  shippedAt?: number;
  cancelledAt?: number;
  /** When the owner last sent a payment reminder. */
  remindedAt?: number;
  resi?: string;
  /** Placed outside the admin's hours. */
  afterHours: boolean;
};

export type Card =
  | { type: "catalog"; ids: string[] }
  | { type: "product"; id: string; stock: Record<string, number>; focus?: string }
  | { type: "colour"; colour: string; matches: { product: string; variant: string; stock: number }[] }
  | { type: "cart"; lines: PricedLine[]; quote: Quote; city?: string }
  | { type: "shipping"; city: string; zone: ZoneId; perKg: number; days: [number, number]; free: boolean }
  | { type: "invoice"; code: string }
  | { type: "status"; code: string; status?: OrderStatus }
  | { type: "handoff" };

/** A tap target under a message. `text` is sent as the customer's message. */
export type Button = { label: string; text: string };

export type Author = "customer" | "bot" | "admin" | "system";

/** What the assistant did to produce a reply: the actions asked for and what the shop engine answered. */
export type Trace = { actions: Action[]; results: Result[] };

export type Msg = {
  id: string;
  from: Author;
  text: string;
  at: number;
  cards?: Card[];
  buttons?: Button[];
  /** How a bot message was produced. */
  mode?: "ai" | "quick";
  /** Milliseconds the bot needed to answer. */
  ms?: number;
  trace?: Trace;
};

export type Conv = {
  id: string;
  name: string;
  phone: string;
  /** The visitor's own simulated chat. */
  live: boolean;
  lang: Lang;
  cart: Line[];
  customer: Customer;
  stage: Stage;
  /** The admin has taken over; the assistant stays quiet. */
  handoff: boolean;
  /** Why the assistant asked for a human. Empty when it did not. */
  flag?: string;
  /** A question the assistant is waiting on, so a one-word answer makes sense. */
  pending?: { kind: "colour"; product: string; qty: number; options?: string[] } | { kind: "city" };
  /** The product last shown or added, so "mau 2 ya" knows what "2" means. */
  focus?: { product: string; variant?: string };
  unread: number;
  messages: Msg[];
  tags: string[];
};

export type World = {
  stock: Stock;
  orders: Order[];
  settings: Settings;
};

/* ---------- the owner's activity feed ---------- */

export type LogKind = "answer" | "cart" | "shipping" | "order" | "paid" | "packed" | "shipped" | "cancelled" | "reminder" | "handoff" | "takeover" | "giveback" | "admin" | "stock" | "rule";

/** One line of the live feed. Text is built in the reader's language when shown. */
export type LogEntry = {
  id: string;
  at: number;
  kind: LogKind;
  /** Customer the line is about. */
  who?: string;
  convId?: string;
  code?: string;
  amount?: number;
  /** Product, city, reason or rule, already readable. */
  detail?: string;
  on?: boolean;
};

/* ---------- actions: the only way a reply changes anything ---------- */

export type Action =
  | { type: "show"; product?: string; variant?: string }
  | { type: "add"; product: string; variant?: string; qty: number }
  | { type: "remove"; product: string; variant?: string }
  | { type: "clear" }
  | { type: "customer"; name?: string; city?: string; address?: string }
  | { type: "shipping"; city: string }
  | { type: "checkout"; payment?: Payment }
  | { type: "track"; code?: string }
  | { type: "paid"; code?: string }
  | { type: "handoff"; reason: string };

export type AddProblem = "unknown_product" | "need_variant" | "unknown_variant" | "sold_out" | "short" | "bad_qty";
export type CheckoutProblem = "empty" | "need_name" | "need_city" | "need_address" | "need_payment" | "cod_area" | "cod_off" | "stock";

export type Result =
  | { kind: "show"; product?: string; variant?: string; ok: boolean; left?: number }
  | { kind: "add"; ok: true; product: string; variant: string; qty: number; inCart: number }
  | { kind: "add"; ok: false; product?: string; variant?: string; qty: number; problem: AddProblem; left?: number; options?: string[] }
  | { kind: "remove"; ok: boolean; product: string; variant?: string }
  | { kind: "clear" }
  | { kind: "customer"; changed: (keyof Customer)[]; cityUnknown?: string }
  | { kind: "shipping"; ok: true; city: string; zone: ZoneId }
  | { kind: "shipping"; ok: false; city: string }
  | { kind: "checkout"; ok: true; code: string }
  | { kind: "checkout"; ok: false; problem: CheckoutProblem; detail?: string }
  | { kind: "track"; ok: boolean; code?: string }
  | { kind: "paid"; ok: boolean; code?: string; already?: boolean; waiting?: boolean }
  | { kind: "handoff"; reason: string };

/** What the chat API answers. */
export type ChatApiReply = { mode: "ai"; reply: string; actions: Action[]; model: string } | { mode: "unavailable"; reason: string };
