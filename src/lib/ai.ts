import { findProduct, products } from "../data/catalog.ts";
import { cityLabel, defaultSettings, faqs, store, zones } from "../data/store.ts";
import type { Payment, Settings } from "../data/store.ts";
import { quote, rupiah, wibClock } from "./engine.ts";
import { faqAnswer } from "./quick.ts";
import { findCity, findProducts, findVariants, normalize } from "./nlu.ts";
import type { Action, Customer, Lang, Line, Stage, Stock } from "./types.ts";

/**
 * The AI mode. One request per customer message: the model reads the shop facts
 * and live stock, writes the reply, and lists the actions it wants (add to cart,
 * checkout...). The actions are checked here and applied by the same engine as
 * the quick mode, so the model can never invent a price, a colour or stock.
 */

export type ChatContext = {
  lang: Lang;
  cart: Line[];
  customer: Customer;
  stage: Stage;
  stock: Stock;
  settings: Settings;
  orders: { code: string; status: string; total: number }[];
  now: number;
};

export type Turn = { role: "user" | "assistant"; content: string };

const ACTION_TYPES = ["show", "add", "remove", "clear", "customer", "shipping", "checkout", "track", "handoff"] as const;

/** Strict JSON schema: every field is always present, empty when unused. */
export const replySchema = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "actions"],
  properties: {
    reply: { type: "string" },
    actions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "product", "variant", "qty", "name", "city", "address", "payment", "reason", "code"],
        properties: {
          type: { type: "string", enum: [...ACTION_TYPES] },
          product: { type: "string" },
          variant: { type: "string" },
          qty: { type: "integer" },
          name: { type: "string" },
          city: { type: "string" },
          address: { type: "string" },
          payment: { type: "string", enum: ["", "qris", "transfer", "cod"] },
          reason: { type: "string" },
          code: { type: "string" },
        },
      },
    },
  },
} as const;

/* ---------- the prompt ---------- */

function catalogBlock(stock: Stock): string {
  return products
    .map((product) => {
      const variants = product.variants.map((variant) => `${variant.name}=${stock[product.id]?.[variant.name] ?? 0}`).join(", ");
      return `- ${product.id} | ${product.name} | ${rupiah(product.price)} | ${product.specs.en} | ${product.desc.en}${product.restock ? ` | restock of sold-out colours: ${product.restock.en}` : ""}\n  stock: ${variants}`;
    })
    .join("\n");
}

function zonesBlock(): string {
  return zones.map((zone) => `- ${zone.label.en}: ${rupiah(zone.perKg)}/kg, ${zone.days[0]}-${zone.days[1]} days${zone.java ? ", Java" : ""}`).join("\n");
}

function contextBlock(ctx: ChatContext): string {
  const zone = ctx.customer.city ? findCity(normalize(ctx.customer.city))?.zone : undefined;
  const q = quote(ctx.cart, zone, ctx.settings);
  const cart = ctx.cart.length
    ? `${ctx.cart.map((line) => `${line.qty} x ${line.product} / ${line.variant}`).join("; ")}. Subtotal ${rupiah(q.subtotal)}${q.discount ? `, reseller discount -${rupiah(q.discount)}` : ""}${zone ? `, shipping ${q.shipping ? rupiah(q.shipping) : "FREE"} (${q.weightKg} kg), total ${rupiah(q.total)}` : ""}`
    : "empty";
  const customer = [ctx.customer.name && `name ${ctx.customer.name}`, ctx.customer.city && `city ${cityLabel(ctx.customer.city)}`, ctx.customer.address && `address ${ctx.customer.address}`].filter(Boolean).join(", ") || "unknown";
  const orders = ctx.orders.length ? ctx.orders.map((order) => `${order.code} ${order.status} ${rupiah(order.total)}`).join("; ") : "none";
  return `Time now: ${wibClock(ctx.now, "en")} WIB. Admin hours ${store.adminHours.open}:00-${store.adminHours.close}:00 WIB.
Cart: ${cart}
Customer: ${customer}
Checkout stage: ${ctx.stage}
Orders in this chat: ${orders}
Settings: COD ${ctx.settings.cod ? "on (Greater Malang only)" : "OFF"}; free shipping ${ctx.settings.freeShipping ? `on (Java, from ${rupiah(store.freeShippingMin)})` : "OFF"}; reseller price ${ctx.settings.reseller ? `on (${store.resellerMin}+ pcs per order, -15%)` : "OFF"}`;
}

export function systemPrompt(ctx: ChatContext): string {
  const faq = faqs.map((entry) => `- ${faqAnswer(entry, ctx.settings, "en").replace(/\*/g, "")}`).join("\n");
  return `You are Sigap, the WhatsApp assistant of Rinai Hijab, a modest-wear shop in Malang, Indonesia (a fictional shop in a demo). Owner/admin: ${store.owner}.

Write like a friendly Indonesian online-shop admin: short WhatsApp messages (1-3 short paragraphs, max ~70 words), call the customer "Kak", at most one or two emoji. Reply in the language of the customer's last message (Indonesian or English). WhatsApp formatting only: *bold* with single asterisks, no markdown headings, no tables. Never invent products, colours, prices, stock, policies, discounts, links or bank accounts. Only facts below.

Respond with JSON: {"reply": "...", "actions": [...]}. Every action has all fields; use "" or 0 for unused ones. Use product ids and exact variant names from the catalog.
- show {product, variant?}: show a product card (stock check, photos). Colour-only questions: show with product "" and variant = colour. Whole catalog: show with both "".
- add {product, variant, qty}: put in cart when the customer clearly wants to buy. Ask for the colour (and size for the gamis) first if missing. Check stock first: never add more than in stock.
- remove {product, variant?} / clear: change the cart.
- customer {name, city, address}: save details as soon as the customer gives them.
- shipping {city}: shipping quote card for a city.
- checkout {payment}: when the customer wants to finish. The system asks for missing name, address or payment and shows the invoice with the total, QRIS and bank details. Do not write totals for a new order yourself; say the invoice is below. COD only for Greater Malang.
- track {code}: order status card.
- handoff {reason}: complaints, damaged/wrong items, custom or uniform orders, or when the customer asks for a human. Say ${store.owner} will reply here (after ${store.adminHours.open}:00 WIB if outside admin hours).
Checkout flow: cart -> name -> full address with city -> payment (QRIS, bank transfer, or COD in Malang when COD is on). One question at a time. Payments are confirmed by the payment system, which then messages the customer by itself; never confirm a payment yourself. If the customer says they have paid, use track so the status card shows what the system knows. Prices are fixed: never offer a discount that is not listed below.

CATALOG (id | name | price | specs | description; stock per variant):
${catalogBlock(ctx.stock)}

SHIPPING from Malang (per started kg; most hijab orders are under 1 kg):
${zonesBlock()}

POLICIES:
${faq}

LIVE STATE:
${contextBlock(ctx)}`;
}

/* ---------- checking what the model proposes ---------- */

type RawAction = Partial<Record<"type" | "product" | "variant" | "name" | "city" | "address" | "payment" | "reason" | "code", string> & { qty: number }>;

function resolveProduct(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  if (findProduct(raw)) return raw;
  return findProducts(normalize(raw))[0]?.product.id;
}

function resolveVariant(productId: string, raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const product = findProduct(productId)!;
  const exact = product.variants.find((variant) => variant.name.toLowerCase() === raw.trim().toLowerCase());
  if (exact) return exact.name;
  const hits = findVariants(product, normalize(raw));
  return hits.length === 1 ? hits[0]!.variant.name : raw;
}

/** Turns the model's raw actions into engine actions, dropping anything malformed. */
export function toActions(raw: unknown): Action[] {
  if (!Array.isArray(raw)) return [];
  const actions: Action[] = [];
  for (const item of raw.slice(0, 6) as RawAction[]) {
    if (!item || typeof item !== "object") continue;
    const s = (value: unknown, max = 160) => (typeof value === "string" ? value.trim().slice(0, max) : "");
    switch (item.type) {
      case "show": {
        const product = resolveProduct(s(item.product));
        const variant = s(item.variant, 40);
        actions.push(product ? { type: "show", product, ...(variant ? { variant: resolveVariant(product, variant) } : {}) } : { type: "show", ...(variant ? { variant } : {}) });
        break;
      }
      case "add": {
        const product = resolveProduct(s(item.product));
        if (!product) break;
        const variant = resolveVariant(product, s(item.variant, 40));
        actions.push({ type: "add", product, ...(variant ? { variant } : {}), qty: Math.max(1, Math.min(200, Math.floor(Number(item.qty) || 1))) });
        break;
      }
      case "remove": {
        const product = resolveProduct(s(item.product));
        if (!product) break;
        const variant = resolveVariant(product, s(item.variant, 40));
        actions.push({ type: "remove", product, ...(variant ? { variant } : {}) });
        break;
      }
      case "clear":
        actions.push({ type: "clear" });
        break;
      case "customer": {
        const name = s(item.name, 40);
        const city = s(item.city, 40);
        const address = s(item.address);
        if (name || city || address) actions.push({ type: "customer", ...(name ? { name } : {}), ...(city ? { city } : {}), ...(address ? { address } : {}) });
        break;
      }
      case "shipping": {
        const city = s(item.city, 40);
        if (city) actions.push({ type: "shipping", city });
        break;
      }
      case "checkout": {
        const payment = s(item.payment) as Payment | "";
        actions.push({ type: "checkout", ...(payment === "qris" || payment === "transfer" || payment === "cod" ? { payment } : {}) });
        break;
      }
      case "track": {
        const code = s(item.code, 10).toUpperCase();
        actions.push({ type: "track", ...(/^RH-[A-Z0-9]{4}$/.test(code) ? { code } : {}) });
        break;
      }
      case "handoff":
        actions.push({ type: "handoff", reason: s(item.reason, 80) || "Minta admin" });
        break;
    }
  }
  return actions;
}

/** Cleans the reply text: no reasoning blocks, no markdown the phone cannot show. */
export function cleanReply(text: unknown): string {
  return String(text || "")
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "*$1*")
    .replace(/^#+\s*/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 1200);
}

/* ---------- validating what the browser sends ---------- */

/** Reads the chat context from an untrusted request body, keeping only known products and sane numbers. */
export function readContext(body: Record<string, unknown>, now: number): ChatContext {
  const obj = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});
  const stockIn = obj(body.stock);
  const stock: Stock = {};
  for (const product of products) {
    const row = obj(stockIn[product.id]);
    stock[product.id] = Object.fromEntries(product.variants.map((variant) => [variant.name, Math.max(0, Math.min(999, Math.floor(Number(row[variant.name] ?? variant.stock)) || 0))]));
  }
  const cart: Line[] = (Array.isArray(body.cart) ? body.cart : [])
    .slice(0, 20)
    .map((line) => obj(line))
    .filter((line) => typeof line.product === "string" && findProduct(line.product) && typeof line.variant === "string")
    .map((line) => ({ product: String(line.product), variant: String(line.variant).slice(0, 40), qty: Math.max(1, Math.min(200, Math.floor(Number(line.qty)) || 1)) }));
  const c = obj(body.customer);
  const str = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").slice(0, max) : undefined);
  const customer: Customer = { name: str(c.name, 40), city: str(c.city, 40), address: str(c.address, 160) };
  const st = obj(body.settings);
  const settings: Settings = {
    cod: typeof st.cod === "boolean" ? st.cod : defaultSettings.cod,
    freeShipping: typeof st.freeShipping === "boolean" ? st.freeShipping : defaultSettings.freeShipping,
    reseller: typeof st.reseller === "boolean" ? st.reseller : defaultSettings.reseller,
  };
  const stages: Stage[] = ["browse", "name", "address", "payment", "awaiting"];
  const stage = stages.includes(body.stage as Stage) ? (body.stage as Stage) : "browse";
  const orders = (Array.isArray(body.orders) ? body.orders : [])
    .slice(0, 5)
    .map((order) => obj(order))
    .filter((order) => typeof order.code === "string" && /^RH-[A-Z0-9]{4}$/.test(order.code))
    .map((order) => ({ code: String(order.code), status: String(order.status || "").slice(0, 12), total: Math.max(0, Number(order.total) || 0) }));
  return { lang: body.lang === "en" ? "en" : "id", cart, customer, stage, stock, settings, orders, now };
}

/* ---------- calling the model ---------- */

const API_URL = process.env.CHAT_API_URL || "https://api.groq.com/openai/v1/chat/completions";

type ModelChoice = { id: string; extra?: Record<string, unknown> };

/** Tried in order. Free-tier limits are counted per model, so each one adds capacity. */
const MODELS: ModelChoice[] = [
  { id: "openai/gpt-oss-120b", extra: { reasoning_effort: "low" } },
  { id: "openai/gpt-oss-20b", extra: { reasoning_effort: "low" } },
  { id: "qwen/qwen3.8-27b", extra: { reasoning_effort: "none" } },
];

const DEADLINE_MS = 20_000;
const PER_CALL_MS = 11_000;

/** A model that answered "rate limited" rests until its limit resets. */
const restingUntil = new Map<string, number>();

export type AiResult = { reply?: string; actions: Action[]; model?: string; attempts: { model: string; result: string }[] };

export async function askModel(key: string, history: Turn[], ctx: ChatContext): Promise<AiResult> {
  const deadline = Date.now() + DEADLINE_MS;
  const attempts: AiResult["attempts"] = [];
  const preferred = (process.env.CHAT_MODEL || "").trim();
  const models = preferred ? [MODELS.find((m) => m.id === preferred) || { id: preferred }, ...MODELS.filter((m) => m.id !== preferred)] : MODELS;
  const messages = [{ role: "system", content: systemPrompt(ctx) }, ...history];

  for (const model of models) {
    const remaining = deadline - Date.now();
    if (remaining < 1500) break;
    if ((restingUntil.get(model.id) ?? 0) > Date.now()) {
      attempts.push({ model: model.id, result: "resting" });
      continue;
    }
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: model.id,
          temperature: 0.3,
          max_completion_tokens: 700,
          messages,
          response_format: { type: "json_schema", json_schema: { name: "sigap_reply", strict: true, schema: replySchema } },
          ...(model.extra || {}),
        }),
        signal: AbortSignal.timeout(Math.max(1000, Math.min(PER_CALL_MS, remaining))),
      });
      if (!response.ok) {
        const problem = (await response.json().catch(() => null)) as { error?: { code?: unknown; type?: unknown } } | null;
        const code = String(problem?.error?.code || problem?.error?.type || "").replace(/[^a-z0-9_]/gi, "").slice(0, 40);
        attempts.push({ model: model.id, result: `${response.status}${code ? ` ${code}` : ""}` });
        if (response.status === 429) {
          const wait = Number(response.headers.get("retry-after")) || 20;
          restingUntil.set(model.id, Date.now() + Math.min(60, Math.max(5, wait)) * 1000);
        }
        if (response.status === 401 || response.status === 403) break;
        continue;
      }
      const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
      const content = data.choices?.[0]?.message?.content || "";
      const parsed = JSON.parse(content) as { reply?: unknown; actions?: unknown };
      const reply = cleanReply(parsed.reply);
      if (!reply) {
        attempts.push({ model: model.id, result: "empty" });
        continue;
      }
      attempts.push({ model: model.id, result: "ok" });
      return { reply, actions: toActions(parsed.actions), model: model.id, attempts };
    } catch (error) {
      attempts.push({ model: model.id, result: (error as Error).name || "error" });
    }
  }
  return { actions: [], attempts };
}
