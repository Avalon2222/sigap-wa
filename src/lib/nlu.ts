import { products } from "../data/catalog.ts";
import type { Product, Variant } from "../data/catalog.ts";
import { zones } from "../data/store.ts";
import type { Zone } from "../data/store.ts";
import type { Lang } from "./types.ts";

/**
 * Reads what customers type in everyday Indonesian or English chat: products,
 * colours, sizes, quantities and cities. Used by the quick mode, which works
 * without a language model, and to check what the model proposes.
 */

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'`]/g, " ")
    .replace(/·/g, " ")
    .replace(/(\d)\s*x\b/g, "$1 x")
    .replace(/\bx\s*(\d)/g, "x $1")
    .replace(/[,;]/g, " , ")
    .replace(/[^a-z0-9,\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const EN_WORDS = new Set(
  "the is are do does you what when where can i have please for how much any with and your my would like want need get there this that we us our of to at on in it still available stock order buy shipping cost colour color size thanks thank hello hi".split(" "),
);
const ID_WORDS = new Set(
  "apa ada yang dan buat untuk jam berapa dong kak ya nggak gak ga bisa mau saya aku masih stok warna ongkir kirim pesan beli harga boleh sama tolong mana gimana bagaimana tidak itu sudah udah dong nih sih yg kah kok deh min admin makasih terima kasih halo pagi siang sore malam ukuran".split(" "),
);

export function detectLang(text: string): Lang | undefined {
  let en = 0;
  let id = 0;
  for (const word of normalize(text).split(" ")) {
    if (EN_WORDS.has(word)) en++;
    if (ID_WORDS.has(word)) id++;
  }
  if (en === id) return undefined;
  return en > id ? "en" : "id";
}

export function has(n: string, words: string[]): boolean {
  return words.some((word) => new RegExp(`(^|\\s)${normalize(word).replace(/\s+/g, "\\s+")}(\\s|$)`).test(n));
}

/* ---------- products ---------- */

type Span = { start: number; end: number };

function spans(n: string, phrase: string): Span[] {
  const found: Span[] = [];
  const p = normalize(phrase);
  if (!p) return found;
  for (let start = n.indexOf(p); start >= 0; start = n.indexOf(p, start + 1)) {
    const end = start + p.length;
    if (!/[a-z0-9]/.test(n[start - 1] || "") && !/[a-z0-9]/.test(n[end] || "")) found.push({ start, end });
  }
  return found;
}

export type ProductHit = Span & { product: Product };

/** Products named in a text, in order. Longer names win, so "pashmina kaos" is not read as just "kaos". */
export function findProducts(n: string): ProductHit[] {
  const phrases = products.flatMap((product) => [product.name, product.short, ...product.aliases].map((phrase) => ({ phrase: normalize(phrase), product })));
  phrases.sort((a, b) => b.phrase.length - a.phrase.length);
  const taken: ProductHit[] = [];
  for (const { phrase, product } of phrases) {
    for (const span of spans(n, phrase)) {
      if (!taken.some((hit) => span.start < hit.end && span.end > hit.start)) taken.push({ ...span, product });
    }
  }
  // The bare word "pashmina" only means the ceruty when nothing more specific is named.
  if (!taken.length) for (const span of spans(n, "pashmina")) taken.push({ ...span, product: products[0]! });
  return taken.sort((a, b) => a.start - b.start);
}

const SIZE = /\b(xxl|xl|l|m|s)\b/;

function colourPart(variant: Variant): string {
  return normalize(variant.name.split("·")[0]!);
}

function sizePart(variant: Variant): string | undefined {
  const parts = variant.name.split("·");
  return parts[1] ? normalize(parts[1]) : undefined;
}

export type VariantHit = Span & { variant: Variant };

function colourPhrases(variant: Variant): string[] {
  const colour = colourPart(variant);
  const aliases = (variant.aliases ?? []).map(normalize).filter((alias) => !SIZE.test(alias.split(" ").pop() || "") || alias.split(" ").length === 1);
  return [colour, ...aliases.map((alias) => alias.replace(/\s+(xxl|xl|l|m|s)$/, ""))].filter(Boolean);
}

/**
 * The variants of one product that a text names. For products with sizes, a colour
 * without a size returns every size of that colour, so the reply can ask which one.
 */
export function findVariants(product: Product, n: string): VariantHit[] {
  const exact = new Map<string, VariantHit>();
  const byColour: { phrase: string; variant: Variant }[] = [];
  for (const variant of product.variants) for (const phrase of colourPhrases(variant)) byColour.push({ phrase, variant });
  byColour.sort((a, b) => b.phrase.length - a.phrase.length);
  const taken: Span[] = [];
  const colours: { span: Span; colour: string }[] = [];
  for (const { phrase, variant } of byColour) {
    for (const span of spans(n, phrase)) {
      if (taken.some((other) => span.start < other.end && span.end > other.start)) continue;
      taken.push(span);
      colours.push({ span, colour: colourPart(variant) });
    }
  }
  const sized = product.variants.some((variant) => sizePart(variant));
  for (const { span, colour } of colours.sort((a, b) => a.span.start - b.span.start)) {
    const options = product.variants.filter((variant) => colourPart(variant) === colour);
    if (!sized) {
      exact.set(options[0]!.name, { ...span, variant: options[0]! });
      continue;
    }
    const after = n.slice(span.end, span.end + 12).match(/^\s*(?:ukuran |size |uk )?(xxl|xl|l|m|s)\b/);
    const anywhere = n.match(/\b(?:ukuran|size|uk)\s*(xxl|xl|l|m|s)\b/);
    const size = after?.[1] ?? anywhere?.[1];
    const match = size ? options.find((variant) => sizePart(variant) === size) : undefined;
    if (match) exact.set(match.name, { ...span, variant: match });
    else for (const variant of options) exact.set(variant.name, { ...span, variant });
  }
  return [...exact.values()];
}

/** Colour words without a product: "warna sage ada di apa aja?" */
export function findColour(n: string): string | undefined {
  const all = products.flatMap((product) => product.variants.flatMap((variant) => colourPhrases(variant).map((phrase) => ({ phrase, colour: colourPart(variant) }))));
  all.sort((a, b) => b.phrase.length - a.phrase.length);
  for (const { phrase, colour } of all) if (spans(n, phrase).length && phrase.length > 2) return colour;
  return undefined;
}

/** Every product variant in a given colour. */
export function variantsInColour(colour: string): { product: Product; variant: Variant }[] {
  const c = normalize(colour);
  return products.flatMap((product) =>
    product.variants
      .filter((variant) => colourPart(variant) === c || colourPhrases(variant).includes(c))
      .map((variant) => ({ product, variant })),
  );
}

/* ---------- quantities ---------- */

const NUMBER_WORDS: Record<string, number> = {
  satu: 1, se: 1, sebiji: 1, sepasang: 2, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11, selusin: 12, sekodi: 20,
  one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12,
};

/** A quantity in a stretch of text: "2", "2 pcs", "x3", "dua", "selusin", "1 lusin", "half a dozen". */
export function parseQty(segment: string): number | undefined {
  const s = ` ${segment} `;
  const unit = s.match(/\b(\d{1,3}|setengah)\s*(lusin|kodi|dozen)\b/);
  if (unit) {
    const base = unit[1] === "setengah" ? 0.5 : Number(unit[1]);
    return Math.round(base * (unit[2] === "kodi" ? 20 : 12));
  }
  if (/\bhalf a dozen\b/.test(s)) return 6;
  const times = s.match(/\bx\s?(\d{1,3})\b/) ?? s.match(/\b(\d{1,3})\s?x\b/);
  if (times) return Number(times[1]);
  const withUnit = s.match(/\b(\d{1,3})\s*(pcs|pc|biji|buah|helai|lembar|pieces|piece|item|items|pasang)\b/);
  if (withUnit) return Number(withUnit[1]);
  const bare = s.match(/(?:^|\s)(\d{1,3})(?=\s)/);
  if (bare && !/^\s*(rb|ribu|k|cm|kg|jam|hari|ld)\b/.test(s.slice((bare.index ?? 0) + bare[0].length))) return Number(bare[1]);
  for (const [word, value] of Object.entries(NUMBER_WORDS)) {
    if (word.length <= 2) continue;
    if (new RegExp(`\\b${word}\\b`).test(s)) return value;
  }
  return undefined;
}

export type ItemRequest = { product: Product; variants: Variant[]; qty?: number; colourWord?: boolean };

/**
 * Splits an order sentence into items: "2 pashmina ceruty sage sama 1 inner hitam",
 * "bergo hitam 2, navy 1". A part without a product name inherits the one before it.
 */
export function parseItems(n: string, focus?: { product: Product; variant?: Variant }): ItemRequest[] {
  const parts = n.split(/\s*(?:,|\bsama\b|\bdan\b|\band\b|\bplus\b|\bterus\b|\btrus\b|\bditambah\b|\btambah\b|\bjuga\b|\+|;)\s*/).filter(Boolean);
  const items: ItemRequest[] = [];
  let lastProduct: Product | undefined;
  for (const [index, part] of parts.entries()) {
    const hits = findProducts(part);
    let product = hits[0]?.product ?? lastProduct;
    // "mau 2 ya" right after a product was shown means two of that one.
    const fromFocus = !product && index === 0 && focus && parseQty(part) !== undefined;
    if (fromFocus) product = focus!.product;
    if (!product) continue;
    let variants = findVariants(product, part).map((hit) => hit.variant);
    if (fromFocus && !variants.length && focus!.variant) variants = [focus!.variant];
    if (!hits.length && !variants.length) continue;
    lastProduct = product;
    const qty = parseQty(hits[0] ? part.replace(part.slice(hits[0].start, hits[0].end), " ") : part);
    items.push({ product, variants, qty, colourWord: variants.length > 0 });
  }
  return items;
}

/* ---------- cities ---------- */

export type CityHit = { key: string; zone: Zone };

/** The destination city named in a text, if it is one the shop ships to. */
export function findCity(n: string): CityHit | undefined {
  const all = zones.flatMap((zone) => zone.cities.map((key) => ({ key, zone })));
  all.sort((a, b) => b.key.length - a.key.length);
  for (const entry of all) if (spans(n, entry.key).length) return entry;
  return undefined;
}

export function zoneOfCity(city: string): Zone | undefined {
  return findCity(normalize(city))?.zone;
}

/** A WhatsApp-style order code, e.g. RH-7K2P. */
export function findOrderCode(text: string): string | undefined {
  return text.toUpperCase().match(/\bRH[-\s]?([A-Z0-9]{4})\b/)?.[1] ? `RH-${text.toUpperCase().match(/\bRH[-\s]?([A-Z0-9]{4})\b/)![1]}` : undefined;
}
