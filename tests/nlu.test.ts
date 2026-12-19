import assert from "node:assert/strict";
import { test } from "node:test";
import { findProduct } from "../src/data/catalog.ts";
import { detectLang, findCity, findColour, findOrderCode, findProducts, findVariants, normalize, parseItems, parseQty } from "../src/lib/nlu.ts";

const ids = (text: string) => findProducts(normalize(text)).map((hit) => hit.product.id);

test("detects the customer's language", () => {
  assert.equal(detectLang("kak pashmina sage masih ada?"), "id");
  assert.equal(detectLang("is the sage shawl still available?"), "en");
  assert.equal(detectLang("RH-7K2P"), undefined);
});

test("finds products by name, short name and everyday words", () => {
  assert.deepEqual(ids("pashmina ceruty sage ready?"), ["pashmina-ceruty"]);
  assert.deepEqual(ids("pashmina kaos milo"), ["pashmina-kaos"], "the longer name wins over 'pashmina'");
  assert.deepEqual(ids("mau bergo hitam sama inner"), ["bergo-jersey", "inner-ninja"]);
  assert.deepEqual(ids("pashmina aja"), ["pashmina-ceruty"], "plain 'pashmina' means the best seller");
  assert.deepEqual(ids("jilbab syari ada?"), ["khimar-wolfis"]);
});

test("reads colours, aliases and sizes", () => {
  const ceruty = findProduct("pashmina-ceruty")!;
  assert.deepEqual(findVariants(ceruty, normalize("yang dongker")).map((hit) => hit.variant.name), ["Navy"]);
  assert.deepEqual(findVariants(ceruty, normalize("dusty pink 2")).map((hit) => hit.variant.name), ["Dusty Pink"]);
  const gamis = findProduct("gamis-linen")!;
  assert.deepEqual(findVariants(gamis, normalize("gamis mocca L")).map((hit) => hit.variant.name), ["Mocca · L"]);
  assert.deepEqual(findVariants(gamis, normalize("gamis sage ukuran xl")).map((hit) => hit.variant.name), ["Sage · XL"]);
  assert.equal(findVariants(gamis, normalize("gamis sage")).length, 3, "a colour without a size lists every size");
  assert.equal(findColour(normalize("warna lilac ada?")), "lilac");
});

test("reads quantities the way people type them", () => {
  assert.equal(parseQty("mau 2 ya kak"), 2);
  assert.equal(parseQty("x3"), 3);
  assert.equal(parseQty("dua"), 2);
  assert.equal(parseQty("selusin"), 12);
  assert.equal(parseQty("2 lusin"), 24);
  assert.equal(parseQty("1 kodi"), 20);
  assert.equal(parseQty("half a dozen"), 6);
  assert.equal(parseQty("harga 45 rb"), undefined, "a price is not a quantity");
  assert.equal(parseQty("ukuran 110 cm"), undefined);
});

test("splits an order into items and remembers the product just shown", () => {
  const items = parseItems(normalize("mau 2 pashmina ceruty sage sama 1 inner hitam"));
  assert.deepEqual(
    items.map((item) => [item.product.id, item.variants.map((v) => v.name), item.qty]),
    [
      ["pashmina-ceruty", ["Sage"], 2],
      ["inner-ninja", ["Hitam"], 1],
    ],
  );
  const same = parseItems(normalize("bergo hitam 2, navy 1"));
  assert.deepEqual(same.map((item) => [item.product.id, item.variants[0]!.name, item.qty]), [
    ["bergo-jersey", "Hitam", 2],
    ["bergo-jersey", "Navy", 1],
  ]);
  const ceruty = findProduct("pashmina-ceruty")!;
  const focused = parseItems(normalize("mau 3 ya"), { product: ceruty, variant: ceruty.variants[4] });
  assert.deepEqual(focused.map((item) => [item.product.id, item.variants[0]!.name, item.qty]), [["pashmina-ceruty", "Navy", 3]]);
});

test("finds the destination city and its zone", () => {
  assert.equal(findCity(normalize("ongkir ke jakarta selatan"))?.key, "jakarta selatan");
  assert.equal(findCity(normalize("kirim ke Bandar Lampung"))?.zone.id, "sumatra");
  assert.equal(findCity(normalize("Jl. Ijen 5, Klojen, Malang"))?.zone.id, "malang");
  assert.equal(findCity(normalize("ke paris dong")), undefined);
});

test("reads order codes", () => {
  assert.equal(findOrderCode("cek pesanan rh-7k2p dong"), "RH-7K2P");
  assert.equal(findOrderCode("RH 7K2P"), "RH-7K2P");
  assert.equal(findOrderCode("halo"), undefined);
});
