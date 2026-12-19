import assert from "node:assert/strict";
import { test } from "node:test";
import { seed } from "../src/lib/seed.ts";
import { DAYTIME, NIGHT, chat } from "./helpers.ts";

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
  assert.equal(world.orders[0]!.status, "paid");
  assert.equal(world.orders[0]!.total, 133_000);
  assert.equal(world.stock["pashmina-ceruty"]!["Sage"], 12);
  assert.equal(conv.stage, "browse");
});

test("the same flow in English, with the product remembered", () => {
  const { turns, world } = chat(["hi, do you have the ceruty shawl in navy?", "i'd like 3 please", "checkout", "Sarah", "12 Jalan Sudirman, Jakarta Selatan", "bank transfer", "i have paid"]);
  assert.match(turns[0]!.text, /^Yes!/);
  assert.match(turns[1]!.text, /3 × Pashmina Ceruty Babydoll – Navy/);
  assert.match(turns[4]!.text, /How would you like to pay/, "a house number is not read as a quantity");
  assert.match(turns[5]!.text, /transfer exactly/);
  assert.equal(world.orders[0]!.payment, "transfer");
  assert.equal(world.orders[0]!.status, "paid");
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

test("removing items and clearing the cart", () => {
  const { turns } = chat(["mau 2 bergo hitam dan 1 bros gold", "ga jadi bros", "keranjang", "kosongkan keranjang"]);
  assert.equal(turns[1]!.conv.cart.length, 1);
  assert.ok(turns[2]!.cards.some((card) => card.type === "cart"));
  assert.deepEqual(turns[3]!.conv.cart, []);
});

test("last night's chats build a believable dashboard", () => {
  const now = Date.UTC(2026, 11, 19, 3, 30); // 10:30 WIB
  const { world, convs } = seed(now);
  assert.equal(convs.length, 5);
  assert.equal(world.orders.length, 4);
  assert.ok(world.orders.every((order) => order.afterHours), "every seeded order came in while the shop was closed");
  assert.deepEqual(world.orders.map((order) => order.status).sort(), ["awaiting", "packed", "paid", "shipped"]);
  assert.ok(convs.some((conv) => conv.flag), "one chat waits for the admin");
  assert.ok(convs.every((conv) => conv.messages.every((message) => message.at <= now)), "nothing is dated in the future");
  for (const [product, variants] of Object.entries(world.stock)) for (const [variant, count] of Object.entries(variants)) assert.ok(count >= 0, `${product} ${variant}`);
});
