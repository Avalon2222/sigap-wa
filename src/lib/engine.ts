import { findProduct, findVariant, products } from "../data/catalog.ts";
import { store, zones } from "../data/store.ts";
import type { Payment, Settings, Zone } from "../data/store.ts";
import { findCity, normalize } from "./nlu.ts";
import type { Action, Card, Conv, Line, Order, OrderStatus, PricedLine, Quote, Result, Stock, World } from "./types.ts";

/**
 * The shop's rules. Every change a chat makes (cart, customer details, orders,
 * stock) goes through `apply`, whether the reply came from the language model
 * or from the quick mode, so prices and stock are always computed here.
 */

/* ---------- time in WIB ---------- */

const WIB_OFFSET = 7 * 60 * 60 * 1000;

export function wibHour(at: number): number {
  return new Date(at + WIB_OFFSET).getUTCHours();
}

export function wibClock(at: number, lang: "id" | "en" = "id"): string {
  const date = new Date(at + WIB_OFFSET);
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  return lang === "id" ? `${hh}.${mm}` : `${hh}:${mm}`;
}

export function isAfterHours(at: number): boolean {
  const hour = wibHour(at);
  return hour < store.adminHours.open || hour >= store.adminHours.close;
}

/* ---------- money ---------- */

export function rupiah(value: number): string {
  return `Rp ${Math.round(value).toLocaleString("id-ID").replace(/,/g, ".")}`;
}

/* ---------- pricing ---------- */

export function pricedLines(lines: Line[]): PricedLine[] {
  return lines.map((line) => ({ ...line, price: findProduct(line.product)?.price ?? 0 }));
}

export function quote(lines: Line[], zone: Zone | undefined, settings: Settings): Quote {
  const priced = pricedLines(lines);
  const pieces = priced.reduce((sum, line) => sum + line.qty, 0);
  const subtotal = priced.reduce((sum, line) => sum + line.price * line.qty, 0);
  const discount = settings.reseller && pieces >= store.resellerMin ? Math.round((subtotal * store.resellerDiscount) / 100) * 100 : 0;
  const grams = priced.reduce((sum, line) => sum + (findProduct(line.product)?.weight ?? 0) * line.qty, 0);
  const weightKg = Math.max(1, Math.ceil(grams / 1000));
  const shippingFull = zone ? zone.perKg * weightKg : 0;
  const free = Boolean(zone && settings.freeShipping && zone.java && subtotal - discount >= store.freeShippingMin);
  const shipping = free ? 0 : shippingFull;
  return { subtotal, discount, shipping, shippingFull, weightKg, total: subtotal - discount + shipping, pieces };
}

/* ---------- stock ---------- */

export function stockOf(stock: Stock, product: string, variant: string): number {
  return stock[product]?.[variant] ?? 0;
}

export function inCart(lines: Line[], product: string, variant: string): number {
  return lines.filter((line) => line.product === product && line.variant === variant).reduce((sum, line) => sum + line.qty, 0);
}

export function productStock(stock: Stock, productId: string): Record<string, number> {
  const product = findProduct(productId);
  return Object.fromEntries((product?.variants ?? []).map((variant) => [variant.name, stockOf(stock, productId, variant.name)]));
}

/* ---------- order codes ---------- */

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** mulberry32: a tiny seeded generator, so codes are stable in tests. */
function generator(seed: number): () => number {
  let a = Math.floor(seed) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCode(seed: number, taken: Set<string>): string {
  const next = generator(seed);
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = "";
    for (let i = 0; i < 4; i++) code += CODE_CHARS[Math.floor(next() * CODE_CHARS.length)];
    const full = `${store.codePrefix}-${code}`;
    if (!taken.has(full)) return full;
  }
  return `${store.codePrefix}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

export function uniqueCodeFor(code: string): number {
  let hash = 0;
  for (const char of code) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  return 101 + (hash % 899);
}

export function resiFor(code: string): string {
  let hash = 7;
  for (const char of code) hash = (hash * 131 + char.charCodeAt(0)) % 1_000_000_007;
  return `DEMO${String(hash).padStart(10, "0").slice(0, 10)}`;
}

/* ---------- applying actions ---------- */

export type Applied = { conv: Conv; world: World; results: Result[]; cards: Card[] };

function zoneFor(city?: string): Zone | undefined {
  return city ? findCity(normalize(city))?.zone : undefined;
}

function cleanText(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Title case for names typed in lowercase: "dinda ayu" -> "Dinda Ayu". */
export function tidyName(name: string): string {
  const clean = cleanText(name, 40).replace(/^(nama(ku| saya)?|atas nama|an|a\.n\.?|my name is|i am|i m|saya|aku)\s+/i, "").replace(/[^\p{L}\s.'-]/gu, "").trim();
  return clean === clean.toLowerCase() ? clean.replace(/\b\p{L}/gu, (letter) => letter.toUpperCase()) : clean;
}

export function apply(conv: Conv, world: World, actions: Action[], now: number): Applied {
  let c: Conv = { ...conv, cart: [...conv.cart], customer: { ...conv.customer } };
  let w: World = { ...world, stock: world.stock, orders: world.orders };
  const results: Result[] = [];
  const cards: Card[] = [];

  for (const action of actions.slice(0, 8)) {
    switch (action.type) {
      case "show": {
        const product = action.product ? findProduct(action.product) : undefined;
        if (product) {
          const variant = action.variant ? findVariant(product, action.variant) : undefined;
          cards.push({ type: "product", id: product.id, stock: productStock(w.stock, product.id), ...(variant ? { focus: variant.name } : {}) });
          c.focus = { product: product.id, ...(variant ? { variant: variant.name } : {}) };
          results.push({ kind: "show", product: product.id, variant: variant?.name, ok: true, ...(variant ? { left: stockOf(w.stock, product.id, variant.name) } : {}) });
        } else if (action.variant) {
          const colour = normalize(action.variant);
          const matches = products.flatMap((p) =>
            p.variants
              .filter((v) => normalize(v.name.split("·")[0]!) === colour)
              .map((v) => ({ product: p.id, variant: v.name, stock: stockOf(w.stock, p.id, v.name) })),
          );
          const label = matches.length ? matches[0]!.variant.split("·")[0]!.trim() : action.variant;
          if (matches.length) cards.push({ type: "colour", colour: label, matches });
          results.push({ kind: "show", variant: label, ok: matches.length > 0 });
        } else {
          cards.push({ type: "catalog", ids: products.map((p) => p.id) });
          results.push({ kind: "show", ok: true });
        }
        break;
      }

      case "add": {
        const qty = Math.floor(Number(action.qty) || 0);
        const product = findProduct(action.product);
        if (!product) {
          results.push({ kind: "add", ok: false, qty, problem: "unknown_product" });
          break;
        }
        if (qty < 1 || qty > 200) {
          results.push({ kind: "add", ok: false, product: product.id, qty, problem: "bad_qty" });
          break;
        }
        const available = product.variants.filter((v) => stockOf(w.stock, product.id, v.name) - inCart(c.cart, product.id, v.name) > 0).map((v) => v.name);
        if (!action.variant) {
          results.push({ kind: "add", ok: false, product: product.id, qty, problem: "need_variant", options: available });
          break;
        }
        const variant = findVariant(product, action.variant);
        if (!variant) {
          results.push({ kind: "add", ok: false, product: product.id, variant: action.variant, qty, problem: "unknown_variant", options: available });
          break;
        }
        const left = stockOf(w.stock, product.id, variant.name) - inCart(c.cart, product.id, variant.name);
        if (left <= 0) {
          results.push({ kind: "add", ok: false, product: product.id, variant: variant.name, qty, problem: "sold_out", left: 0, options: available });
          break;
        }
        if (qty > left) {
          results.push({ kind: "add", ok: false, product: product.id, variant: variant.name, qty, problem: "short", left, options: available });
          break;
        }
        const index = c.cart.findIndex((line) => line.product === product.id && line.variant === variant.name);
        if (index >= 0) c.cart[index] = { ...c.cart[index]!, qty: c.cart[index]!.qty + qty };
        else c.cart.push({ product: product.id, variant: variant.name, qty });
        c.focus = { product: product.id, variant: variant.name };
        results.push({ kind: "add", ok: true, product: product.id, variant: variant.name, qty, inCart: inCart(c.cart, product.id, variant.name) });
        break;
      }

      case "remove": {
        const before = c.cart.length;
        c.cart = c.cart.filter((line) => !(line.product === action.product && (!action.variant || line.variant === action.variant)));
        results.push({ kind: "remove", ok: c.cart.length < before, product: action.product, variant: action.variant });
        break;
      }

      case "clear": {
        c.cart = [];
        results.push({ kind: "clear" });
        break;
      }

      case "customer": {
        const changed: ("name" | "city" | "address")[] = [];
        let cityUnknown: string | undefined;
        if (action.name && cleanText(action.name, 40)) {
          c.customer.name = tidyName(action.name);
          if (c.customer.name) changed.push("name");
        }
        if (action.address && cleanText(action.address, 160).length >= 8) {
          c.customer.address = cleanText(action.address, 160);
          changed.push("address");
          const fromAddress = findCity(normalize(action.address));
          if (fromAddress && !action.city) {
            c.customer.city = fromAddress.key;
            changed.push("city");
          }
        }
        if (action.city) {
          const hit = findCity(normalize(action.city));
          if (hit) {
            c.customer.city = hit.key;
            changed.push("city");
          } else cityUnknown = cleanText(action.city, 40);
        }
        results.push({ kind: "customer", changed, ...(cityUnknown ? { cityUnknown } : {}) });
        break;
      }

      case "shipping": {
        const hit = findCity(normalize(action.city || ""));
        if (!hit) {
          results.push({ kind: "shipping", ok: false, city: cleanText(action.city, 40) });
          break;
        }
        if (!c.customer.city) c.customer.city = hit.key;
        const q = quote(c.cart, hit.zone, w.settings);
        cards.push({ type: "shipping", city: hit.key, zone: hit.zone.id, perKg: hit.zone.perKg, days: hit.zone.days, free: c.cart.length > 0 && q.shipping === 0 });
        results.push({ kind: "shipping", ok: true, city: hit.key, zone: hit.zone.id });
        break;
      }

      case "checkout": {
        const fail = (problem: Extract<Result, { kind: "checkout"; ok: false }>["problem"], detail?: string) =>
          results.push({ kind: "checkout", ok: false, problem, ...(detail ? { detail } : {}) });
        if (!c.cart.length) {
          fail("empty");
          break;
        }
        const short = c.cart.find((line) => stockOf(w.stock, line.product, line.variant) < line.qty);
        if (short) {
          fail("stock", `${short.product}|${short.variant}`);
          break;
        }
        if (!c.customer.name) {
          c.stage = "name";
          fail("need_name");
          break;
        }
        if (!c.customer.address) {
          c.stage = "address";
          fail("need_address");
          break;
        }
        const zone = zoneFor(c.customer.city);
        if (!zone) {
          c.stage = "address";
          fail("need_city");
          break;
        }
        const payment: Payment | undefined = action.payment;
        if (!payment) {
          c.stage = "payment";
          const q = quote(c.cart, zone, w.settings);
          cards.push({ type: "cart", lines: pricedLines(c.cart), quote: q, city: c.customer.city });
          fail("need_payment");
          break;
        }
        if (payment === "cod" && !w.settings.cod) {
          c.stage = "payment";
          fail("cod_off");
          break;
        }
        if (payment === "cod" && zone.id !== "malang") {
          c.stage = "payment";
          fail("cod_area");
          break;
        }
        const code = makeCode(now + w.orders.length * 7919, new Set(w.orders.map((order) => order.code)));
        const q = quote(c.cart, zone, w.settings);
        const uniqueCode = payment === "transfer" ? uniqueCodeFor(code) : 0;
        const order: Order = {
          code,
          convId: c.id,
          name: c.customer.name,
          city: c.customer.city!,
          zone: zone.id,
          address: c.customer.address,
          lines: pricedLines(c.cart),
          quote: q,
          uniqueCode,
          total: q.total + uniqueCode,
          payment,
          // COD is confirmed straight away: the courier collects the money.
          status: payment === "cod" ? "paid" : "awaiting",
          createdAt: now,
          ...(payment === "cod" ? { paidAt: now } : {}),
          afterHours: isAfterHours(now),
        };
        const stock: Stock = { ...w.stock };
        for (const line of c.cart) stock[line.product] = { ...stock[line.product], [line.variant]: stockOf(stock, line.product, line.variant) - line.qty };
        w = { ...w, stock, orders: [order, ...w.orders] };
        c.cart = [];
        c.stage = payment === "cod" ? "browse" : "awaiting";
        cards.push({ type: "invoice", code });
        results.push({ kind: "checkout", ok: true, code });
        break;
      }

      case "track": {
        const mine = w.orders.filter((order) => order.convId === c.id);
        const order = action.code ? w.orders.find((o) => o.code === action.code!.toUpperCase()) : (mine.find((o) => o.status !== "cancelled") ?? mine[0]);
        if (order) cards.push({ type: "status", code: order.code, status: order.status });
        results.push({ kind: "track", ok: Boolean(order), code: order?.code ?? action.code });
        break;
      }

      case "paid": {
        // A customer saying "I have paid" never settles an order: only the payment
        // system (or the owner) does. The claim is checked against the order instead.
        const mine = w.orders.filter((o) => o.convId === c.id && o.status !== "cancelled");
        const order = action.code ? w.orders.find((o) => o.code === action.code) : (mine.find((o) => o.status === "awaiting") ?? mine[0]);
        if (!order) {
          results.push({ kind: "paid", ok: false });
          break;
        }
        if (order.status === "awaiting") {
          cards.push({ type: "invoice", code: order.code });
          results.push({ kind: "paid", ok: false, code: order.code, waiting: true });
          break;
        }
        cards.push({ type: "status", code: order.code, status: order.status });
        results.push({ kind: "paid", ok: true, code: order.code, already: true });
        break;
      }

      case "handoff": {
        c = { ...c, flag: cleanText(action.reason, 80) || "Minta admin", unread: c.unread };
        cards.push({ type: "handoff" });
        results.push({ kind: "handoff", reason: c.flag! });
        break;
      }
    }
  }

  // A newer card of the same kind replaces the older one in a single reply.
  const seen = new Set<string>();
  const unique = cards.reverse().filter((card) => {
    const key = card.type === "product" ? `product:${card.id}` : card.type;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { conv: c, world: w, results, cards: unique.reverse() };
}

/* ---------- payments and the owner's steps ---------- */

const NEXT: Partial<Record<OrderStatus, OrderStatus>> = { awaiting: "paid", paid: "packed", packed: "shipped" };

export function nextStatus(status: OrderStatus): OrderStatus | undefined {
  return NEXT[status];
}

/** The payment system reports money received. In a real setup this is the gateway's webhook. */
export function confirmPayment(world: World, code: string, now: number): { world: World; order?: Order } {
  const order = world.orders.find((o) => o.code === code);
  if (!order || order.status !== "awaiting") return { world };
  const updated: Order = { ...order, status: "paid", paidAt: now };
  return { world: { ...world, orders: world.orders.map((o) => (o.code === code ? updated : o)) }, order: updated };
}

export function advanceOrder(world: World, code: string, now: number): { world: World; order?: Order } {
  const order = world.orders.find((o) => o.code === code);
  if (!order) return { world };
  let updated: Order;
  if (order.status === "awaiting") updated = { ...order, status: "paid", paidAt: now };
  else if (order.status === "paid") updated = { ...order, status: "packed", packedAt: now };
  else if (order.status === "packed") updated = { ...order, status: "shipped", shippedAt: now, resi: resiFor(order.code) };
  else return { world, order };
  return { world: { ...world, orders: world.orders.map((o) => (o.code === code ? updated : o)) }, order: updated };
}

/** An unpaid order is cancelled and its items go back on the shelf. */
export function cancelOrder(world: World, code: string, now: number): { world: World; order?: Order } {
  const order = world.orders.find((o) => o.code === code);
  if (!order || order.status !== "awaiting") return { world };
  const updated: Order = { ...order, status: "cancelled", cancelledAt: now };
  const stock: Stock = { ...world.stock };
  for (const line of order.lines) stock[line.product] = { ...stock[line.product], [line.variant]: stockOf(stock, line.product, line.variant) + line.qty };
  return { world: { ...world, stock, orders: world.orders.map((o) => (o.code === code ? updated : o)) }, order: updated };
}

export function markReminded(world: World, code: string, now: number): { world: World; order?: Order } {
  const order = world.orders.find((o) => o.code === code);
  if (!order || order.status !== "awaiting") return { world };
  const updated: Order = { ...order, remindedAt: now };
  return { world: { ...world, orders: world.orders.map((o) => (o.code === code ? updated : o)) }, order: updated };
}

export function zoneById(id: string): Zone | undefined {
  return zones.find((zone) => zone.id === id);
}

/** When a paid order leaves the warehouse, in words. */
export function shipDay(now: number, lang: "id" | "en"): string {
  const date = new Date(now + WIB_OFFSET);
  const day = date.getUTCDay();
  if (day !== 0 && wibHour(now) < store.shipCutoff) return lang === "id" ? "hari ini" : "today";
  if (day === 6 || day === 0) return lang === "id" ? "hari Senin" : "on Monday";
  return lang === "id" ? "besok pagi" : "tomorrow morning";
}
