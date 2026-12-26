import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync } from "node:fs";
import { photoPath, products } from "../src/data/catalog.ts";
import { faqs, zones } from "../src/data/store.ts";
import { COPY } from "../src/lib/i18n.ts";

test("every product is complete in both languages", () => {
  const ids = products.map((product) => product.id);
  assert.equal(new Set(ids).size, ids.length, "ids are unique");
  for (const product of products) {
    assert.match(product.id, /^[a-z0-9-]+$/, product.id);
    assert.ok(product.price >= 10_000 && product.price % 1000 === 0, `${product.id} price`);
    assert.ok(product.weight > 0, `${product.id} weight`);
    assert.ok(product.desc.id.length > 30 && product.desc.en.length > 30, `${product.id} description`);
    assert.notEqual(product.desc.id, product.desc.en, product.id);
    const names = product.variants.map((variant) => variant.name);
    assert.equal(new Set(names).size, names.length, `${product.id} variants are unique`);
    for (const variant of product.variants) {
      assert.match(variant.hex, /^#[0-9a-f]{6}$/, `${product.id} ${variant.name} colour`);
      assert.ok(Number.isInteger(variant.stock) && variant.stock >= 0, `${product.id} ${variant.name} stock`);
    }
    if (product.variants.some((variant) => variant.stock === 0)) assert.ok(product.restock, `${product.id} needs a restock date for sold-out colours`);
  }
});

test("every colour has its photo in both sizes", () => {
  for (const product of products)
    for (const variant of product.variants)
      for (const size of [200, 640] as const) assert.ok(existsSync(new URL(`../public${photoPath(product, variant, size)}`, import.meta.url)), photoPath(product, variant, size));
});

test("a city belongs to exactly one shipping zone", () => {
  const seen = new Map<string, string>();
  for (const zone of zones) {
    for (const city of zone.cities) {
      assert.ok(!seen.has(city), `${city} is in ${seen.get(city)} and ${zone.id}`);
      seen.set(city, zone.id);
    }
  }
  assert.ok(zones.find((zone) => zone.id === "malang")!.java);
  assert.ok(!zones.find((zone) => zone.id === "sumatra")!.java);
});

test("every common answer exists in both languages", () => {
  for (const faq of faqs) {
    assert.ok(faq.keywords.length > 0, faq.id);
    assert.ok(faq.answer.id.length > 40 && faq.answer.en.length > 40, faq.id);
  }
});

test("the interface has the same text keys in Indonesian and English", () => {
  const shape = (value: unknown): unknown =>
    Array.isArray(value) ? value.map(shape) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)])) : typeof value;
  assert.deepEqual(shape(COPY.en), shape(COPY.id));
});
