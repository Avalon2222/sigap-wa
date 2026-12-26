import assert from "node:assert/strict";
import { test } from "node:test";
import { confirmPayment } from "../src/lib/engine.ts";
import { notifyStatus } from "../src/lib/notify.ts";
import { faqAnswer } from "../src/lib/quick.ts";
import { faqs } from "../src/data/store.ts";
import { seed } from "../src/lib/seed.ts";
import { traceSteps } from "../src/lib/trace.ts";
import { DAYTIME, NIGHT, chat, freshWorld } from "./helpers.ts";

test("a whole order at night, in Indonesian", () => {
  const { turns, world, conv } = chat(
    ["halo kak", "pashmina ceruty sage masih ada?", "mau 2 ya kak sama inner hitam 1", "checkout", "Dinda Ayu", "Jl. Cempaka No 12, Medan Baru, Medan", "qris", "sudah bayar"],
    NIGHT,
  );
  assert.match(turns[0]!.text, /Selamat malam/);
  assert.match(turns[1]!.text, /ready \*14 pcs\*/);
  assert.deepEqual(turns[2]!.conv.cart, [
    { product: "pashmina-ceruty", variant: "Sage", qty: 2 },
    { product: "inner-ninja", variant: "Hitam", qty: 1 },
  ]);
  assert.match(turns[3]!.text, /nama penerima/);
  assert.match(turns[4]!.text, /alamat lengkap/);
  assert.ok(turns[5]!.cards.some((card) => card.type === "cart"));
  assert.deepEqual(turns[5]!.buttons.map((b) => b.label), ["QRIS", "Transfer bank"], "no COD outside Malang");
  assert.ok(turns[6]!.cards.some((card) => card.type === "invoice"));
  assert.match(turns[6]!.text, /besok pagi/, "paid at night ships the next morning");
  assert.equal(world.orders[0]!.status, "awaiting", "saying 'sudah bayar' does not settle the order");
  assert.match(turns[7]!.text, /belum terbaca di sistem/);
  assert.ok(turns[7]!.cards.some((card) => card.type === "invoice"), "the invoice is shown again");
  assert.equal(world.orders[0]!.total, 133_000);
  assert.equal(world.stock["pashmina-ceruty"]!["Sage"], 12);
  assert.equal(conv.stage, "awaiting");

  // The payment arrives from the gateway; only then is the order paid.
  const settled = confirmPayment(world, world.orders[0]!.code, NIGHT + 600_000);
  assert.equal(settled.order!.status, "paid");
  assert.match(notifyStatus(settled.order!, "id", NIGHT + 600_000)!.text, /terverifikasi otomatis/);
  const after = chat(["sudah bayar kak"], NIGHT + 660_000, { conv, world: settled.world });
  assert.match(after.turns[0]!.text, /sudah kami terima/);
});

test("the same flow in English, with the product remembered", () => {
  const { turns, world } = chat(["hi, do you have the ceruty shawl in navy?", "i'd like 3 please", "checkout", "Sarah", "12 Jalan Sudirman, Jakarta Selatan", "bank transfer", "i have paid"]);
  assert.match(turns[0]!.text, /^Yes!/);
  assert.match(turns[1]!.text, /3 × Pashmina Ceruty Babydoll – Navy/);
  assert.match(turns[4]!.text, /How would you like to pay/, "a house number is not read as a quantity");
  assert.match(turns[5]!.text, /transfer exactly/);
  assert.equal(world.orders[0]!.payment, "transfer");
  assert.equal(world.orders[0]!.status, "awaiting");
  assert.match(turns[6]!.text, /hasn't reached our system/);
});

test("sold out, short stock and a size question", () => {
  const { turns } = chat(["bergo army ready?", "mau 10 bergo maroon", "mau gamis sage", "L"]);
  assert.match(turns[0]!.text, /habis/);
  assert.match(turns[0]!.text, /Kamis depan/);
  assert.match(turns[1]!.text, /tinggal \*4 pcs\*/);
  assert.deepEqual(turns[1]!.buttons.map((b) => b.label), ["Ambil 4"]);
  assert.match(turns[2]!.text, /ukuran apa/);
  assert.deepEqual(turns[3]!.conv.cart, [{ product: "gamis-linen", variant: "Sage · L", qty: 1 }]);
});

test("colour questions, shipping questions and the reseller nudge", () => {
  const { turns } = chat(["warna lilac ada?", "ongkir ke bandung", "mau 12 paris hitam"]);
  assert.ok(turns[0]!.cards.some((card) => card.type === "colour"));
  assert.match(turns[1]!.text, /Bandung/);
  assert.match(turns[1]!.text, /Rp 16\.000\/kg/);
  assert.match(turns[2]!.text, /Harga reseller aktif/);
});

test("COD for Malang addresses", () => {
  const { turns, world } = chat(["mau 1 inner putih", "co", "salsa", "malang", "Jl. Ijen 5, Klojen, Malang", "cod"]);
  assert.match(turns[3]!.text, /kirim ke Malang/);
  assert.ok(turns[4]!.buttons.some((b) => b.label === "COD"));
  assert.equal(world.orders[0]!.payment, "cod");
});

test("complaints and custom orders go to the admin; FAQs are answered", () => {
  const { turns, conv } = chat(["paket saya rusak, mau komplain", "jam buka?", "bisa cod?", "asdfgh"], NIGHT);
  assert.ok(turns[0]!.cards.some((card) => card.type === "handoff"));
  assert.match(turns[0]!.text, /08\.00 WIB/, "at night it says when the admin is back");
  assert.equal(conv.flag, "Komplain pelanggan");
  assert.match(turns[1]!.text, /08\.00–21\.00/);
  assert.match(turns[2]!.text, /Malang Raya/);
  assert.match(turns[3]!.text, /belum menangkap/);
  const custom = chat(["bisa bordir nama untuk seragam 40 pcs?"], DAYTIME);
  assert.equal(custom.conv.flag, "Pesanan custom / seragam");
});

test("answers follow the rules the owner switched on", () => {
  const off = { ...freshWorld(), settings: { cod: false, freeShipping: false, reseller: false } };
  const closed = chat(["bisa cod?", "ada harga reseller?", "bisa kurang ga kak?", "bayarnya gimana?"], DAYTIME, { world: off });
  assert.match(closed.turns[0]!.text, /COD sedang tidak tersedia/);
  assert.match(closed.turns[1]!.text, /ditutup sementara/);
  assert.match(closed.turns[2]!.text, /belum ada promo/);
  assert.doesNotMatch(closed.turns[3]!.text, /COD/);

  const open = chat(["bisa kurang ga kak?", "boleh nego?"], DAYTIME);
  assert.match(open.turns[0]!.text, /harga pas/);
  assert.match(open.turns[0]!.text, /12 pcs atau lebih/);
  assert.match(open.turns[0]!.text, /gratis ongkir se-Jawa/);
  assert.match(open.turns[1]!.text, /harga pas/);
  for (const faq of faqs) for (const lang of ["id", "en"] as const) assert.ok(faqAnswer(faq, off.settings, lang).length > 20, `${faq.id} ${lang}`);
});

test("every reply can be explained step by step", () => {
  const { turns } = chat(["pashmina ceruty sage masih ada?", "mau 20 bergo maroon", "jam buka?", "checkout"]);
  const steps = turns.map((turn) => traceSteps({ actions: [], results: turn.results }, "id"));
  assert.match(steps[0]![0]!.text, /Pashmina Ceruty Sage: sisa 14 pcs/);
  assert.equal(steps[1]![0]!.tone, "stop");
  assert.match(steps[1]![0]!.text, /tinggal 4 pcs/);
  assert.equal(steps[2]![0]!.tone, "info");
  assert.match(steps[3]![0]!.text, /keranjang kosong/);
  assert.match(traceSteps({ actions: [], results: turns[0]!.results }, "en")[0]!.text, /14 left/);
});

test("removing items and clearing the cart", () => {
  const { turns } = chat(["mau 2 bergo hitam dan 1 bros gold", "ga jadi bros", "keranjang", "kosongkan keranjang"]);
  assert.equal(turns[1]!.conv.cart.length, 1);
  assert.ok(turns[2]!.cards.some((card) => card.type === "cart"));
  assert.deepEqual(turns[3]!.conv.cart, []);
});

test("last night's chats build a believable dashboard", () => {
  const now = Date.UTC(2026, 11, 19, 3, 30); // 10:30 WIB
  const { world, convs, log } = seed(now);
  assert.equal(convs.length, 5);
  assert.ok(log.length >= 10, "the feed tells what happened overnight");
  assert.ok(log.every((entry, index) => index === 0 || log[index - 1]!.at >= entry.at), "newest first");
  assert.equal(log.filter((entry) => entry.kind === "order").length, 4);
  assert.equal(log.filter((entry) => entry.kind === "paid").length, 2, "two payments came through the gateway");
  assert.ok(log.some((entry) => entry.kind === "handoff"));
  assert.ok(convs.every((conv) => conv.messages.every((message) => message.from !== "customer" || !/sudah bayar|have paid/i.test(message.text))), "payments are events, not claims");
  assert.equal(world.orders.length, 4);
  assert.ok(world.orders.every((order) => order.afterHours), "every seeded order came in while the shop was closed");
  assert.deepEqual(world.orders.map((order) => order.status).sort(), ["awaiting", "packed", "paid", "shipped"]);
  assert.ok(convs.some((conv) => conv.flag), "one chat waits for the admin");
  assert.ok(convs.every((conv) => conv.messages.every((message) => message.at <= now)), "nothing is dated in the future");
  for (const [product, variants] of Object.entries(world.stock)) for (const [variant, count] of Object.entries(variants)) assert.ok(count >= 0, `${product} ${variant}`);
});
