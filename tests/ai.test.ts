import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { openingStock } from "../src/data/catalog.ts";
import { askModel, cleanReply, readContext, replySchema, systemPrompt, toActions } from "../src/lib/ai.ts";
import type { ChatContext } from "../src/lib/ai.ts";
import { aiTurn } from "../src/lib/quick.ts";
import { DAYTIME, freshConv, freshWorld } from "./helpers.ts";

const ctx = (over: Partial<ChatContext> = {}): ChatContext => ({
  lang: "id",
  cart: [],
  customer: {},
  stage: "browse",
  stock: openingStock(),
  settings: { cod: true, freeShipping: true, reseller: true },
  orders: [],
  now: DAYTIME,
  ...over,
});

const blank = { product: "", variant: "", qty: 0, name: "", city: "", address: "", payment: "", reason: "", code: "" };

test("the prompt carries live stock and stays small enough for the free tier", () => {
  const prompt = systemPrompt(ctx({ cart: [{ product: "bergo-jersey", variant: "Hitam", qty: 2 }], customer: { city: "medan" } }));
  assert.match(prompt, /Lilac=0/);
  assert.match(prompt, /Cart: 2 x bergo-jersey \/ Hitam/);
  assert.match(prompt, /shipping Rp 28\.000/);
  assert.ok(prompt.length < 9000, `prompt is ${prompt.length} characters`);
});

test("the strict schema lists every field as required", () => {
  const item = replySchema.properties.actions.items;
  assert.deepEqual([...item.required].sort(), Object.keys(item.properties).sort());
});

test("model actions are checked: names resolve, unknown things are dropped", () => {
  const actions = toActions([
    { ...blank, type: "add", product: "Pashmina Ceruty Babydoll", variant: "sage", qty: 2 },
    { ...blank, type: "add", product: "unicorn scarf", variant: "gold", qty: 1 },
    { ...blank, type: "add", product: "bergo-jersey", variant: "Hitam", qty: 9999 },
    { ...blank, type: "checkout", payment: "bitcoin" },
    { ...blank, type: "track", code: "rh-7k2p" },
    { ...blank, type: "explode" },
    "nonsense",
  ]);
  assert.deepEqual(actions, [
    { type: "add", product: "pashmina-ceruty", variant: "Sage", qty: 2 },
    { type: "add", product: "bergo-jersey", variant: "Hitam", qty: 200 },
    { type: "checkout" },
    { type: "track", code: "RH-7K2P" },
  ]);
});

test("the browser's context is clamped to known products and sane numbers", () => {
  const read = readContext({ stock: { "pashmina-ceruty": { Sage: -5, Navy: 1e9 } }, cart: [{ product: "nope", variant: "x", qty: 1 }, { product: "inner-ninja", variant: "Hitam", qty: 0 }], stage: "hack", orders: [{ code: "DROP TABLE", status: "x" }] }, DAYTIME);
  assert.equal(read.stock["pashmina-ceruty"]!["Sage"], 0);
  assert.equal(read.stock["pashmina-ceruty"]!["Navy"], 999);
  assert.equal(read.stock["bergo-jersey"]!["Hitam"], 18, "missing rows fall back to the catalog");
  assert.deepEqual(read.cart, [{ product: "inner-ninja", variant: "Hitam", qty: 1 }]);
  assert.equal(read.stage, "browse");
  assert.deepEqual(read.orders, []);
});

test("replies are cleaned for WhatsApp", () => {
  assert.equal(cleanReply("<think>hmm</think>## Halo\n**Siap**, Kak"), "Halo\n*Siap*, Kak");
});

test("when an action fails, the shop's own sentence replaces the model's promise", () => {
  const turn = aiTurn("Siap, sudah aku masukkan ke keranjang ya Kak!", [{ type: "add", product: "pashmina-ceruty", variant: "Lilac", qty: 1 }], "mau lilac 1", freshConv(), freshWorld(), DAYTIME, "id");
  assert.match(turn.text, /habis/);
  assert.deepEqual(turn.conv.cart, []);
});

test("a successful model turn keeps its words and gains the cart card and buttons", () => {
  const turn = aiTurn("Siap Kak, 2 bergo hitam masuk keranjang. Mau tambah apa lagi?", [{ type: "add", product: "bergo-jersey", variant: "Hitam", qty: 2 }], "mau 2 bergo hitam", freshConv(), freshWorld(), DAYTIME, "id");
  assert.match(turn.text, /^Siap Kak/);
  assert.ok(turn.cards.some((card) => card.type === "cart"));
  assert.ok(turn.buttons.some((b) => b.text === "Checkout"));
});

test("an order made by the model gets the engine's exact invoice sentence", () => {
  const conv = { ...freshConv(), cart: [{ product: "inner-ninja", variant: "Hitam", qty: 2 }], customer: { name: "Nadia", city: "surabaya", address: "Jl. Darmo 8, Surabaya" } };
  const turn = aiTurn("Pesanan sudah dibuat, totalnya Rp 10.000 saja!", [{ type: "checkout", payment: "qris" }], "qris aja", conv, freshWorld(), DAYTIME, "id");
  assert.match(turn.text, /Total \*Rp 42\.000\*/);
  assert.ok(turn.cards.some((card) => card.type === "invoice"));
});

test("a city named in the message is kept even when the model sends no action", () => {
  const conv = { ...freshConv(), cart: [{ product: "inner-ninja", variant: "Hitam", qty: 1 }] };
  const turn = aiTurn("Ongkir ke Surabaya Rp 12.000/kg ya Kak.", [], "kirim ke surabaya berapa ongkirnya?", conv, freshWorld(), DAYTIME, "id");
  assert.equal(turn.conv.customer.city, "surabaya");
  assert.ok(turn.cards.some((card) => card.type === "shipping"));
  assert.match(turn.text, /^Ongkir ke Surabaya/);
});

/* ---------- the provider call, with fetch replaced ---------- */

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("moves to the next model when one is rate limited", async () => {
  const asked: string[] = [];
  globalThis.fetch = (async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as { model: string; response_format: { type: string } };
    asked.push(body.model);
    assert.equal(body.response_format.type, "json_schema");
    if (body.model === "openai/gpt-oss-120b") return new Response(JSON.stringify({ error: { code: "rate_limit_exceeded" } }), { status: 429, headers: { "retry-after": "7" } });
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ reply: "Ada, Kak!", actions: [{ ...blank, type: "show", product: "bergo-jersey", variant: "Hitam" }] }) } }] }), { status: 200 });
  }) as typeof fetch;
  const result = await askModel("test-key", [{ role: "user", content: "bergo hitam ada?" }], ctx());
  assert.deepEqual(asked, ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
  assert.equal(result.reply, "Ada, Kak!");
  assert.equal(result.model, "openai/gpt-oss-20b");
  assert.deepEqual(result.actions, [{ type: "show", product: "bergo-jersey", variant: "Hitam" }]);
  assert.deepEqual(result.attempts.map((a) => a.result), ["429 rate_limit_exceeded", "ok"]);

  // The limited model rests, so the next message goes straight to the second one.
  asked.length = 0;
  await askModel("test-key", [{ role: "user", content: "halo" }], ctx());
  assert.deepEqual(asked, ["openai/gpt-oss-20b"]);
});

test("gives up cleanly on a bad key so the quick mode can answer", async () => {
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return new Response("{}", { status: 401 });
  }) as unknown as typeof fetch;
  const result = await askModel("bad", [{ role: "user", content: "halo" }], ctx());
  assert.equal(result.reply, undefined);
  assert.equal(calls, 1);
});
