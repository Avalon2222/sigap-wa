import assert from "node:assert/strict";
import { test } from "node:test";
import { zones } from "../src/data/store.ts";
import { advanceOrder, apply, cancelOrder, confirmPayment, isAfterHours, makeCode, markReminded, quote, rupiah, tidyName, uniqueCodeFor } from "../src/lib/engine.ts";
import { notifyStatus, reminderMsg } from "../src/lib/notify.ts";
import { DAYTIME, NIGHT, freshConv, freshWorld } from "./helpers.ts";

const zone = (id: string) => zones.find((z) => z.id === id)!;
const settings = { cod: true, freeShipping: true, reseller: true };

test("formats rupiah the Indonesian way", () => {
  assert.equal(rupiah(1234500), "Rp 1.234.500");
  assert.equal(rupiah(0), "Rp 0");
});

test("prices: reseller discount, weight and free shipping", () => {
  const small = quote([{ product: "pashmina-ceruty", variant: "Sage", qty: 2 }], zone("sumatra"), settings);
  assert.deepEqual([small.subtotal, small.discount, small.weightKg, small.shipping, small.total], [90_000, 0, 1, 28_000, 118_000]);

  const reseller = quote([{ product: "segi-paris", variant: "Hitam", qty: 12 }], zone("jawa"), settings);
  assert.equal(reseller.discount, 45_000, "15% from 12 pieces");
  assert.equal(reseller.shipping, 0, "Rp 300.000 - 45.000 = Rp 255.000 is above the free-shipping minimum for Java");
  assert.equal(reseller.total, 255_000);
});

test("free shipping needs Java and the minimum, and can be switched off", () => {
  const lines = [{ product: "gamis-linen", variant: "Mocca · M", qty: 2 }];
  assert.equal(quote(lines, zone("jawa"), settings).shipping, 0);
  assert.equal(quote(lines, zone("jawa"), settings).shippingFull, 32_000, "1.2 kg rounds up to 2 kg");
  assert.equal(quote(lines, zone("sulawesi"), settings).shipping, 70_000);
  assert.equal(quote(lines, zone("jawa"), { ...settings, freeShipping: false }).shipping, 32_000);
  assert.equal(quote(Array(1).fill({ product: "segi-paris", variant: "Hitam", qty: 12 }), zone("jawa"), { ...settings, reseller: false }).discount, 0);
});

test("adding to the cart respects stock", () => {
  const world = freshWorld();
  const conv = freshConv();
  const sold = apply(conv, world, [{ type: "add", product: "pashmina-ceruty", variant: "Lilac", qty: 1 }], DAYTIME);
  assert.equal(sold.results[0]!.kind === "add" && !sold.results[0]!.ok && sold.results[0]!.problem, "sold_out");
  const short = apply(conv, world, [{ type: "add", product: "bergo-jersey", variant: "Maroon", qty: 5 }], DAYTIME);
  assert.ok(short.results[0]!.kind === "add" && !short.results[0]!.ok && short.results[0]!.problem === "short" && short.results[0]!.left === 4);
  const noColour = apply(conv, world, [{ type: "add", product: "bergo-jersey", qty: 1 }], DAYTIME);
  assert.ok(noColour.results[0]!.kind === "add" && !noColour.results[0]!.ok && noColour.results[0]!.problem === "need_variant");
  const twice = apply(conv, world, [
    { type: "add", product: "bergo-jersey", variant: "Maroon", qty: 3 },
    { type: "add", product: "bergo-jersey", variant: "Maroon", qty: 2 },
  ], DAYTIME);
  assert.equal(twice.conv.cart[0]!.qty, 3, "the cart counts against stock too");
  assert.equal(twice.world.stock["bergo-jersey"]!["Maroon"], 4, "stock only moves at checkout");
});

test("checkout asks for what is missing, then creates the order and takes stock", () => {
  let world = freshWorld();
  let conv = apply(freshConv(), world, [{ type: "add", product: "khimar-wolfis", variant: "Taupe", qty: 2 }], NIGHT).conv;
  const steps: string[] = [];
  for (const action of [
    { type: "checkout" },
    { type: "customer", name: "dinda ayu" },
    { type: "checkout" },
    { type: "customer", address: "Jl. Setia Budi 21, Medan" },
    { type: "checkout" },
    { type: "checkout", payment: "cod" },
    { type: "checkout", payment: "transfer" },
  ] as const) {
    const done = apply(conv, world, [action], NIGHT);
    conv = done.conv;
    world = done.world;
    const result = done.results[0]!;
    steps.push(result.kind === "checkout" ? (result.ok ? "ok" : result.problem) : result.kind);
  }
  assert.deepEqual(steps, ["need_name", "customer", "need_address", "customer", "need_payment", "cod_area", "ok"]);
  const order = world.orders[0]!;
  assert.equal(order.name, "Dinda Ayu");
  assert.equal(order.city, "medan");
  assert.equal(order.status, "awaiting");
  assert.equal(order.total, order.quote.total + order.uniqueCode);
  assert.ok(order.uniqueCode >= 101 && order.uniqueCode <= 999);
  assert.ok(order.afterHours);
  assert.equal(world.stock["khimar-wolfis"]!["Taupe"], 4);
  assert.deepEqual(conv.cart, []);
  assert.equal(conv.stage, "awaiting");
});

test("COD only inside Malang and only when switched on", () => {
  const world = freshWorld();
  const conv = { ...freshConv(), cart: [{ product: "inner-ninja", variant: "Hitam", qty: 1 }], customer: { name: "Salsa", city: "malang", address: "Jl. Ijen 5, Malang" } };
  const ok = apply(conv, world, [{ type: "checkout", payment: "cod" }], DAYTIME);
  assert.equal(ok.world.orders[0]!.status, "paid", "COD is confirmed straight away");
  const off = apply(conv, { ...world, settings: { ...world.settings, cod: false } }, [{ type: "checkout", payment: "cod" }], DAYTIME);
  assert.ok(off.results[0]!.kind === "checkout" && !off.results[0]!.ok && off.results[0]!.problem === "cod_off");
});

test("only the payment system settles an order; then the owner's steps", () => {
  let world = freshWorld();
  const conv = { ...freshConv(), cart: [{ product: "segi-voal", variant: "Motif Daun", qty: 1 }], customer: { name: "Rani", city: "surabaya", address: "Jl. Darmo 8, Surabaya" } };
  const placed = apply(conv, world, [{ type: "checkout", payment: "qris" }], DAYTIME);
  world = placed.world;
  const code = world.orders[0]!.code;
  const claim = apply(placed.conv, world, [{ type: "paid" }], DAYTIME + 1000);
  assert.equal(claim.world.orders[0]!.status, "awaiting", "a claim changes nothing");
  assert.ok(claim.results[0]!.kind === "paid" && claim.results[0]!.waiting && !claim.results[0]!.ok);
  const settled = confirmPayment(world, code, DAYTIME + 2000);
  assert.equal(settled.order!.status, "paid");
  assert.equal(settled.order!.paidAt, DAYTIME + 2000);
  assert.equal(confirmPayment(settled.world, code, DAYTIME + 2500).order, undefined, "a payment is only taken once");
  const again = apply(placed.conv, settled.world, [{ type: "paid", code }], DAYTIME + 3000);
  assert.ok(again.results[0]!.kind === "paid" && again.results[0]!.already);
  let w = settled.world;
  w = advanceOrder(w, code, DAYTIME + 3000).world;
  assert.equal(w.orders[0]!.status, "packed");
  w = advanceOrder(w, code, DAYTIME + 4000).world;
  assert.equal(w.orders[0]!.status, "shipped");
  assert.match(w.orders[0]!.resi!, /^DEMO\d{10}$/);
  assert.equal(advanceOrder(w, code, DAYTIME + 5000).world.orders[0]!.status, "shipped", "shipped is the last step");
});

test("an unpaid order can be reminded or cancelled, and cancelling returns the stock", () => {
  const world = freshWorld();
  const conv = { ...freshConv(), cart: [{ product: "bergo-jersey", variant: "Maroon", qty: 3 }], customer: { name: "Nadia Putri", city: "surabaya", address: "Jl. Darmo 8, Surabaya" } };
  const placed = apply(conv, world, [{ type: "checkout", payment: "transfer" }], NIGHT);
  const code = placed.world.orders[0]!.code;
  assert.equal(placed.world.stock["bergo-jersey"]!["Maroon"], 1);
  const reminded = markReminded(placed.world, code, DAYTIME);
  assert.equal(reminded.order!.remindedAt, DAYTIME);
  const nudge = reminderMsg(reminded.order!, "id", DAYTIME);
  assert.match(nudge.text, /Kak Nadia/);
  assert.deepEqual(nudge.cards, [{ type: "invoice", code }]);
  const cancelled = cancelOrder(reminded.world, code, DAYTIME + 1000);
  assert.equal(cancelled.order!.status, "cancelled");
  assert.equal(cancelled.world.stock["bergo-jersey"]!["Maroon"], 4, "the three pieces are back");
  assert.match(notifyStatus(cancelled.order!, "id", DAYTIME + 1000)!.text, /kami batalkan/);
  assert.equal(cancelOrder(cancelled.world, code, DAYTIME + 2000).order, undefined, "cancelling twice does nothing");
  assert.equal(advanceOrder(cancelled.world, code, DAYTIME + 3000).world.orders[0]!.status, "cancelled", "a cancelled order does not move");
  const paid = confirmPayment(placed.world, code, DAYTIME);
  assert.equal(cancelOrder(paid.world, code, DAYTIME + 1000).order, undefined, "a paid order cannot be cancelled this way");
});

test("order codes are short, readable and unique", () => {
  const taken = new Set<string>();
  for (let i = 0; i < 300; i++) taken.add(makeCode(1_700_000_000_000 + i * 7919, taken));
  assert.equal(taken.size, 300);
  for (const code of taken) assert.match(code, /^RH-[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(uniqueCodeFor("RH-7K2P"), uniqueCodeFor("RH-7K2P"));
});

test("admin hours and names", () => {
  assert.equal(isAfterHours(DAYTIME), false);
  assert.equal(isAfterHours(NIGHT), true);
  assert.equal(tidyName("atas nama dinda ayu"), "Dinda Ayu");
  assert.equal(tidyName("Rani McKenzie"), "Rani McKenzie");
});
