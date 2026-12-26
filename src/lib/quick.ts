import { findProduct, products } from "../data/catalog.ts";
import type { Product } from "../data/catalog.ts";
import { cityLabel, faqs, paymentLabel, store } from "../data/store.ts";
import type { Faq, Payment, Settings } from "../data/store.ts";
import { apply, isAfterHours, quote, rupiah, shipDay, stockOf, wibHour, zoneById } from "./engine.ts";
import type { Applied } from "./engine.ts";
import { detectLang, findCity, findColour, findOrderCode, findProducts, findVariants, has, normalize, parseItems, parseQty } from "./nlu.ts";
import type { Action, Button, Card, Conv, Lang, Result, World } from "./types.ts";

/**
 * The quick mode: understands common shop questions with keyword rules and answers
 * with fixed sentences. It runs in the browser, needs no API key, and also writes
 * the explanation whenever an action the language model proposed did not go through.
 */

type L = (id: string, en: string) => string;
const say = (lang: Lang): L => (id, en) => (lang === "id" ? id : en);

export type Turn = Applied & { text: string; buttons: Button[] };

/* ---------- wording helpers ---------- */

export function itemLabel(productId: string, variant?: string): string {
  const product = findProduct(productId);
  return `${product?.name ?? productId}${variant ? ` – ${variant}` : ""}`;
}

function list(items: string[], lang: Lang): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${lang === "id" ? "dan" : "and"} ${items[items.length - 1]}`;
}

/**
 * Answers that depend on what the owner has switched on. The rest of the FAQ is
 * fixed text from the shop data.
 */
export function faqAnswer(faq: Faq, settings: Settings, lang: Lang): string {
  const t = say(lang);
  const min = rupiah(store.freeShippingMin);
  switch (faq.id) {
    case "cod":
      return settings.cod
        ? faq.answer[lang]
        : t("Maaf Kak, COD sedang tidak tersedia. Pembayaran bisa lewat QRIS atau transfer bank, ya.", "Sorry, cash on delivery is paused right now. You can pay with QRIS or bank transfer.");
    case "reseller":
      return settings.reseller
        ? faq.answer[lang]
        : t("Program harga reseller sedang ditutup sementara, Kak. Harga yang berlaku sesuai katalog, dan dropship tetap bisa.", "Reseller pricing is paused for now, so catalog prices apply. Dropshipping is still welcome.");
    case "payment":
      return settings.cod
        ? faq.answer[lang]
        : t(
            "Pembayaran bisa lewat QRIS (semua e-wallet dan m-banking) atau transfer bank. Setelah pesanan dibuat, Kakak langsung menerima tagihan di chat ini.",
            "You can pay with QRIS (any e-wallet or banking app) or bank transfer. Once the order is made, the invoice appears right here in the chat.",
          );
    case "discount": {
      const ways: string[] = [];
      if (settings.reseller) ways.push(t(`beli *${store.resellerMin} pcs atau lebih* otomatis diskon 15% (boleh campur produk)`, `*${store.resellerMin} pieces or more* get 15% off automatically (mix and match)`));
      if (settings.freeShipping) ways.push(t(`*gratis ongkir se-Jawa* untuk belanja minimal ${min}`, `*free shipping across Java* from ${min}`));
      if (!ways.length) return t(`${faq.answer.id} Saat ini belum ada promo yang berjalan.`, `${faq.answer.en} There's no promotion running at the moment.`);
      return t(`${faq.answer.id} Tapi ada cara hemat: ${ways.join(", dan ")}.`, `${faq.answer.en} There are ways to save, though: ${ways.join(", and ")}.`);
    }
    default:
      return faq.answer[lang];
  }
}

/* ---------- buttons ---------- */

export function startButtons(lang: Lang): Button[] {
  const t = say(lang);
  return [
    { label: t("Lihat katalog", "See catalog"), text: t("Lihat katalog", "Show me the catalog") },
    { label: t("Cek ongkir", "Shipping cost"), text: t("Cek ongkir", "Shipping cost") },
    { label: t("Cara order", "How to order"), text: t("Cara order gimana?", "How do I order?") },
  ];
}

export function cartButtons(conv: Conv, lang: Lang): Button[] {
  const t = say(lang);
  return [
    { label: "Checkout", text: "Checkout" },
    { label: t("Tambah produk", "Add more"), text: t("Lihat katalog", "Show me the catalog") },
    ...(conv.cart.some((line) => findProduct(line.product)?.category === "pashmina") && !conv.cart.some((line) => line.product === "inner-ninja")
      ? [{ label: t("+ Inner hitam", "+ Black inner"), text: t("Tambah 1 inner ninja hitam", "Add 1 black inner ninja") }]
      : []),
  ];
}

export function paymentButtons(conv: Conv, world: World, lang: Lang): Button[] {
  const t = say(lang);
  const city = conv.customer.city ? findCity(normalize(conv.customer.city)) : undefined;
  return [
    { label: "QRIS", text: t("Bayar pakai QRIS", "Pay with QRIS") },
    { label: t("Transfer bank", "Bank transfer"), text: t("Transfer bank", "Bank transfer") },
    ...(world.settings.cod && city?.zone.id === "malang" ? [{ label: "COD", text: "COD" }] : []),
  ];
}

/* ---------- reading the message ---------- */

const W = {
  handoff: ["admin", "cs", "customer service", "manusia", "orang asli", "operator", "owner", "pemilik", "human", "real person", "agent", "talk to someone", "kak rani", "mbak rani"],
  complaint: ["komplain", "complain", "complaint", "kecewa", "marah", "penipu", "tipu", "belum sampai", "belum datang", "nggak sampai", "gak sampai", "rusak", "sobek", "salah kirim", "cacat", "bolong", "luntur", "refund", "disappointed", "never arrived", "damaged", "wrong item"],
  paid: ["sudah bayar", "udah bayar", "sdh bayar", "sudah transfer", "udah transfer", "udah tf", "sudah tf", "sudah ditransfer", "sudah dibayar", "udah dibayar", "sudah saya bayar", "done bayar", "lunas", "i have paid", "i ve paid", "already paid", "paid", "payment done", "transferred"],
  track: ["status pesanan", "pesanan saya", "pesananku", "cek pesanan", "lacak", "resi", "sudah dikirim belum", "udah dikirim belum", "sampai mana", "dikirim belum", "track", "tracking", "order status", "where is my order", "my order"],
  checkout: ["checkout", "check out", "chekout", "co", "lanjut bayar", "bayar sekarang", "lanjut", "proses", "itu aja", "itu saja", "udah itu aja", "sudah itu saja", "cukup", "segitu aja", "that s all", "thats all", "that is all", "proceed", "pay now"],
  order: ["mau", "pesan", "pesen", "order", "beli", "ambil", "minta", "tambah", "tambahin", "keep", "booking", "add", "buy", "want", "i ll take", "i ll have", "get me", "id like", "i d like"],
  remove: ["hapus", "batal", "batalin", "ga jadi", "gak jadi", "nggak jadi", "tidak jadi", "cancel", "remove", "delete", "kurangi"],
  clear: ["kosongkan", "hapus semua", "batal semua", "reset keranjang", "clear cart", "empty cart", "cancel all"],
  cart: ["keranjang", "cart", "isi pesanan", "pesananku apa", "total belanja", "totalnya", "total berapa", "my basket", "basket"],
  shipping: ["ongkir", "ongkos kirim", "biaya kirim", "kirim ke", "dikirim ke", "shipping", "ship to", "delivery to", "deliver to", "postage"],
  stock: ["ada", "ready", "stok", "stock", "masih", "available", "tersedia", "sisa", "habis", "kosong", "in stock"],
  catalog: ["katalog", "catalog", "catalogue", "produk", "products", "koleksi", "collection", "jual apa", "jualan apa", "list", "daftar", "pricelist", "price list", "lihat", "liat", "semua"],
  howto: ["cara order", "cara pesan", "cara beli", "gimana order", "gimana pesan", "how to order", "how do i order", "how to buy", "how do i buy"],
  greet: ["halo", "hallo", "hai", "hi", "hello", "hey", "assalamualaikum", "assalamu alaikum", "permisi", "pagi", "siang", "sore", "malam", "p", "min", "kak", "good morning", "good evening"],
  thanks: ["makasih", "terima kasih", "trims", "thanks", "thank you", "thx", "suwun", "nuhun", "matur nuwun", "oke makasih"],
  price: ["harga", "berapa", "price", "how much", "harganya"],
};

function payment(n: string): Payment | undefined {
  if (has(n, ["qris", "qr", "scan", "e wallet", "ewallet", "gopay", "ovo", "dana", "shopeepay"])) return "qris";
  if (has(n, ["cod", "bayar di tempat", "bayar ditempat", "cash on delivery"])) return "cod";
  if (has(n, ["transfer", "tf", "bank", "rekening", "va", "virtual account", "bca", "bri", "mandiri", "bni"])) return "transfer";
  return undefined;
}

function matchFaq(n: string): Faq | undefined {
  let best: { faq: Faq; score: number } | undefined;
  for (const faq of faqs) {
    const score = faq.keywords.filter((word) => has(n, [word])).reduce((sum, word) => sum + word.length, 0);
    if (score && (!best || score > best.score)) best = { faq, score };
  }
  return best?.faq;
}

type Intent =
  | { kind: "greet" }
  | { kind: "thanks" }
  | { kind: "howto" }
  | { kind: "faq"; faq: Faq }
  | { kind: "cart" }
  | { kind: "ask-city" }
  | { kind: "ask-colour"; product: string; qty: number; sizes?: string[] }
  | { kind: "actions" }
  | { kind: "fallback" };

export type Plan = { actions: Action[]; intent: Intent; pending?: Conv["pending"] | null; stage?: Conv["stage"] };

/** Decides what a customer message asks for. Pure: nothing changes until `apply`. */
export function interpret(text: string, conv: Conv, world: World): Plan {
  const n = normalize(text);
  if (!n) return { actions: [], intent: { kind: "fallback" } };
  const focusProduct = conv.focus ? findProduct(conv.focus.product) : undefined;
  const focusVariant = focusProduct && conv.focus?.variant ? focusProduct.variants.find((v) => v.name === conv.focus!.variant) : undefined;
  // While answering "name?" or "address?", a house number is not a quantity.
  const collecting = conv.stage === "name" || conv.stage === "address";
  const items = parseItems(n, focusProduct && !collecting ? { product: focusProduct, variant: focusVariant } : undefined);
  const named = findProducts(n);
  const city = findCity(n);
  const code = findOrderCode(text);
  const awaiting = world.orders.find((order) => order.convId === conv.id && order.status === "awaiting");

  // Complaints and requests for a person go to the owner first.
  if (has(n, W.complaint) || (has(n, W.handoff) && !has(n, ["jam", "online", "hour", "hours", "what time"]))) {
    return { actions: [{ type: "handoff", reason: has(n, W.complaint) ? "Komplain pelanggan" : "Minta bicara dengan admin" }], intent: { kind: "actions" } };
  }
  const faq = matchFaq(n);
  if (faq?.id === "custom") return { actions: [{ type: "handoff", reason: "Pesanan custom / seragam" }], intent: { kind: "faq", faq } };

  // "Sudah transfer" is a claim to check, with or without an order in this chat. Bare "paid" or "lunas" only counts when there is one.
  const mine = world.orders.some((order) => order.convId === conv.id);
  const claims = has(n, W.paid) && (awaiting || code || mine || has(n, W.paid.filter((word) => word !== "paid" && word !== "lunas")));
  if (claims) return { actions: [{ type: "paid", ...(code ? { code } : {}) }], intent: { kind: "actions" } };
  if (code || has(n, W.track)) return { actions: [{ type: "track", ...(code ? { code } : {}) }], intent: { kind: "actions" } };

  // Answers to a question the assistant just asked.
  if (conv.stage === "name" && !items.length && n.split(" ").length <= 6 && !has(n, [...W.catalog, ...W.shipping])) {
    return { actions: [{ type: "customer", name: text }, { type: "checkout" }], intent: { kind: "actions" } };
  }
  if (conv.stage === "address" && !items.length && !has(n, [...W.catalog, ...W.cart])) {
    if (n.split(" ").length <= 3 && city) return { actions: [{ type: "customer", city: city.key }, { type: "checkout" }], intent: { kind: "actions" } };
    if (n.length >= 8) return { actions: [{ type: "customer", address: text, ...(city ? { city: city.key } : {}) }, { type: "checkout" }], intent: { kind: "actions" } };
  }
  const pay = payment(n);
  if (pay && conv.cart.length && (conv.stage === "payment" || n.split(" ").length <= 5)) {
    return { actions: [{ type: "checkout", payment: pay }], intent: { kind: "actions" } };
  }

  if (has(n, W.clear)) return { actions: [{ type: "clear" }], intent: { kind: "actions" } };
  if (has(n, W.remove) && items.length) {
    return { actions: items.map((item) => ({ type: "remove", product: item.product.id, ...(item.variants.length === 1 ? { variant: item.variants[0]!.name } : {}) }) as Action), intent: { kind: "actions" } };
  }

  // A colour (and size) after "which colour?".
  if (conv.pending?.kind === "colour" && !named.length) {
    const pending = conv.pending;
    const product = findProduct(pending.product)!;
    let variants = findVariants(product, n).map((hit) => hit.variant);
    const size = n.match(/\b(xxl|xl|l|m|s)\b/)?.[1];
    if (size && pending.options?.length) {
      const pool = variants.length ? variants : product.variants.filter((v) => pending.options!.includes(v.name));
      const sized = pool.filter((v) => normalize(v.name.split("·")[1] || "") === size);
      if (sized.length) variants = sized;
    }
    if (variants.length === 1) {
      return { actions: [{ type: "add", product: product.id, variant: variants[0]!.name, qty: parseQty(n) ?? pending.qty }], intent: { kind: "actions" }, pending: null };
    }
    if (variants.length > 1) return { actions: [], intent: { kind: "ask-colour", product: product.id, qty: parseQty(n) ?? pending.qty, sizes: variants.map((v) => v.name) } };
  }

  const wantsOrder = has(n, W.order) || /^\d/.test(n) || /\bx\s?\d/.test(n);
  if (items.length && wantsOrder && !has(n, ["ada", "ready", "stok", "masih", "available", "berapa", "harga"]) ) {
    const actions: Action[] = [];
    for (const item of items) {
      const qty = item.qty ?? 1;
      if (item.variants.length === 1) actions.push({ type: "add", product: item.product.id, variant: item.variants[0]!.name, qty });
      else if (item.variants.length > 1) return { actions, intent: { kind: "ask-colour", product: item.product.id, qty, sizes: item.variants.map((v) => v.name) } };
      else return { actions, intent: { kind: "ask-colour", product: item.product.id, qty } };
    }
    return { actions, intent: { kind: "actions" }, pending: null };
  }

  if (has(n, W.checkout) && conv.cart.length) return { actions: [{ type: "checkout" }], intent: { kind: "actions" } };
  if (has(n, W.cart)) return { actions: [], intent: { kind: "cart" } };

  // "Ada promo atau gratis ongkir?" asks about the rules, not about a route.
  if (faq?.id === "discount" && !city && !named.length) return { actions: [], intent: { kind: "faq", faq } };

  if (has(n, W.shipping) || (city && !named.length && n.split(" ").length <= 4) || (conv.pending?.kind === "city" && city)) {
    if (city) return { actions: [{ type: "shipping", city: city.key }], intent: { kind: "actions" }, pending: null };
    return { actions: [], intent: { kind: "ask-city" }, pending: { kind: "city" } };
  }

  if (has(n, W.howto)) return { actions: [], intent: { kind: "howto" } };

  if (named.length && faq && (faq.id === "size" || faq.id === "care" || faq.id === "returns")) {
    return { actions: [{ type: "show", product: named[0]!.product.id }], intent: { kind: "faq", faq } };
  }
  if (named.length) {
    const actions: Action[] = named.slice(0, 2).map((hit) => {
      const variants = findVariants(hit.product, n);
      return { type: "show", product: hit.product.id, ...(variants.length ? { variant: variants[0]!.variant.name } : {}) } as Action;
    });
    return { actions, intent: { kind: "actions" } };
  }

  // "Kalau yang lilac?" right after a product was shown is about that product.
  if (focusProduct && !faq && n.split(" ").length <= 5) {
    const hits = findVariants(focusProduct, n);
    if (hits.length) return { actions: [{ type: "show", product: focusProduct.id, variant: hits[0]!.variant.name }], intent: { kind: "actions" } };
  }

  const colour = findColour(n);
  if (colour && (has(n, W.stock) || n.split(" ").length <= 4) && !faq) return { actions: [{ type: "show", variant: colour }], intent: { kind: "actions" } };
  if (faq) return { actions: [], intent: { kind: "faq", faq } };
  if (has(n, W.catalog) || has(n, W.price)) return { actions: [{ type: "show" }], intent: { kind: "actions" } };
  if (has(n, W.thanks)) return { actions: [], intent: { kind: "thanks" } };
  if (has(n, W.greet) || n.length <= 3) return { actions: [], intent: { kind: "greet" } };
  if (has(n, W.checkout) && !conv.cart.length) return { actions: [{ type: "checkout" }], intent: { kind: "actions" } };
  return { actions: [], intent: { kind: "fallback" } };
}

/* ---------- writing the reply ---------- */

function stockLine(product: Product, variant: string, world: World, lang: Lang): string {
  const t = say(lang);
  const left = stockOf(world.stock, product.id, variant);
  if (left <= 0) {
    const others = product.variants.filter((v) => stockOf(world.stock, product.id, v.name) > 0).map((v) => v.name);
    return t(
      `Maaf Kak, *${product.name} – ${variant}* sedang habis 🙏${product.restock ? ` Restok ${product.restock.id}.` : ""}${others.length ? ` Warna yang ready: ${list(others, lang)}.` : ""}`,
      `Sorry, *${product.name} – ${variant}* is sold out 🙏${product.restock ? ` Restocking ${product.restock.en}.` : ""}${others.length ? ` Available: ${list(others, lang)}.` : ""}`,
    );
  }
  const few = left <= 3 ? t(" (tinggal sedikit!)", " (only a few left!)") : "";
  return t(
    `Ada, Kak! *${product.name} – ${variant}* ready *${left} pcs*${few}, harganya ${rupiah(product.price)}.`,
    `Yes! *${product.name} – ${variant}* is in stock, *${left} pcs*${few}, at ${rupiah(product.price)}.`,
  );
}

/** Sentences for the outcome of each action. Also used to correct a language-model reply. */
export function describe(results: Result[], conv: Conv, world: World, lang: Lang, now: number): { lines: string[]; buttons: Button[] } {
  const t = say(lang);
  const lines: string[] = [];
  let buttons: Button[] = [];
  const added: string[] = [];
  const ADDED = "\u0000added";

  for (const result of results) {
    switch (result.kind) {
      case "show": {
        const product = result.product ? findProduct(result.product) : undefined;
        if (product && result.variant) lines.push(stockLine(product, result.variant, world, lang));
        else if (product) {
          const ready = product.variants.filter((v) => stockOf(world.stock, product.id, v.name) > 0).map((v) => v.name);
          lines.push(
            t(
              `*${product.name}* ${rupiah(product.price)}. ${product.desc.id}\n\nWarna ready: ${ready.length ? list(ready, lang) : "sedang habis semua"}.`,
              `*${product.name}* ${rupiah(product.price)}. ${product.desc.en}\n\nIn stock: ${ready.length ? list(ready, lang) : "all sold out for now"}.`,
            ),
          );
          buttons = ready.slice(0, 3).map((variant) => ({ label: `+ ${variant}`, text: t(`Mau 1 ${product.short} ${variant}`, `I'd like 1 ${product.short} ${variant}`) }));
        } else if (result.variant) {
          lines.push(
            result.ok
              ? t(`Warna *${result.variant}* ada di produk berikut, Kak. Stoknya langsung terlihat di kartu 👇`, `*${result.variant}* comes in these products. Stock is shown on the card 👇`)
              : t(`Warna ${result.variant} belum ada di koleksi kami, Kak.`, `We don't carry ${result.variant} yet.`),
          );
        } else {
          lines.push(t("Ini koleksi Rinai Hijab hari ini, Kak. Ketik nama produk untuk cek warna dan stok, atau langsung pesan, misalnya *“mau 2 pashmina ceruty sage”* ✨", "Here is today's Rinai Hijab collection. Type a product to check colours and stock, or order right away, e.g. *“2 ceruty shawls in sage”* ✨"));
        }
        break;
      }

      case "add": {
        if (result.ok) {
          added.push(`*${result.qty} × ${itemLabel(result.product, result.variant)}*`);
          if (added.length === 1) lines.push(ADDED);
          break;
        }
        const product = result.product ? findProduct(result.product) : undefined;
        const name = product?.name ?? "";
        if (result.problem === "need_variant" || result.problem === "unknown_variant") {
          lines.push(t(`${name} mau warna apa, Kak? Yang ready: ${list(result.options ?? [], lang)}.`, `Which colour for the ${name}? In stock: ${list(result.options ?? [], lang)}.`));
        } else if (result.problem === "sold_out") {
          lines.push(stockLine(product!, result.variant!, world, lang));
        } else if (result.problem === "short") {
          lines.push(t(`Stok *${name} – ${result.variant}* tinggal *${result.left} pcs*, Kak. Mau ambil ${result.left} saja?`, `Only *${result.left} pcs* of *${name} – ${result.variant}* left. Shall I add ${result.left}?`));
          buttons = [{ label: t(`Ambil ${result.left}`, `Add ${result.left}`), text: t(`Mau ${result.left} ${product!.short} ${result.variant}`, `I'd like ${result.left} ${product!.short} ${result.variant}`) }];
        } else if (result.problem === "bad_qty") {
          lines.push(t("Jumlahnya berapa, Kak?", "How many would you like?"));
        } else {
          lines.push(t("Produk itu belum ada di katalog kami, Kak.", "We don't have that product in our catalog."));
        }
        break;
      }

      case "remove":
        lines.push(
          result.ok
            ? t(`${itemLabel(result.product, result.variant)} sudah dihapus dari keranjang.`, `Removed ${itemLabel(result.product, result.variant)} from your cart.`)
            : t("Produk itu tidak ada di keranjang, Kak.", "That item isn't in your cart."),
        );
        break;

      case "clear":
        lines.push(t("Keranjang sudah dikosongkan, Kak.", "Your cart is empty now."));
        break;

      case "customer":
        if (result.cityUnknown) lines.push(t(`Maaf Kak, kota ${result.cityUnknown} belum ada di daftar kirim kami. Boleh tulis kota/kabupaten terdekat?`, `Sorry, ${result.cityUnknown} isn't on our shipping list yet. Could you type the nearest city?`));
        break;

      case "shipping": {
        if (!result.ok) {
          lines.push(t(`Kota ${result.city || "itu"} belum ada di daftar kami, Kak. Coba tulis nama kota/kabupatennya, misalnya “Medan” atau “Sleman”.`, `I couldn't find ${result.city || "that city"}. Try the city name, e.g. “Medan” or “Sleman”.`));
          break;
        }
        const zone = zoneById(result.zone)!;
        const q = quote(conv.cart, zone, world.settings);
        const eta = zone.days[0] === zone.days[1] ? `${zone.days[0]}` : `${zone.days[0]}–${zone.days[1]}`;
        const forCart = conv.cart.length
          ? t(`Untuk keranjang Kakak (${q.weightKg} kg) ongkirnya *${q.shipping ? rupiah(q.shipping) : "GRATIS 🎉"}*.`, `For your cart (${q.weightKg} kg) shipping is *${q.shipping ? rupiah(q.shipping) : "FREE 🎉"}*.`)
          : t(`Ongkir reguler *${rupiah(zone.perKg)}/kg*, kebanyakan pesanan di bawah 1 kg.`, `Regular shipping is *${rupiah(zone.perKg)}/kg*; most orders weigh under 1 kg.`);
        const promo =
          world.settings.freeShipping && zone.java && q.shipping > 0
            ? t(` Gratis ongkir se-Jawa untuk belanja min. ${rupiah(store.freeShippingMin)}.`, ` Free shipping across Java from ${rupiah(store.freeShippingMin)}.`)
            : "";
        lines.push(
          t(
            `Kirim ke *${cityLabel(result.city)}* (${zone.label.id}) estimasi ${eta} hari. ${forCart}${promo}${zone.id === "malang" && world.settings.cod ? " Bisa COD juga 👍" : ""}`,
            `Shipping to *${cityLabel(result.city)}* (${zone.label.en}) takes about ${eta} day${eta === "1" ? "" : "s"}. ${forCart}${promo}${zone.id === "malang" && world.settings.cod ? " COD available too 👍" : ""}`,
          ),
        );
        break;
      }

      case "checkout": {
        if (result.ok) {
          const order = world.orders.find((o) => o.code === result.code)!;
          if (order.payment === "qris") {
            lines.push(
              t(
                `Pesanan *${order.code}* sudah dibuat 🎉 Total *${rupiah(order.total)}*. Silakan scan QRIS di tagihan, bisa pakai semua e-wallet dan m-banking. Begitu pembayaran masuk, saya kabari di sini dan pesanan dikemas ${shipDay(now, lang)}.`,
                `Order *${order.code}* is placed 🎉 Total *${rupiah(order.total)}*. Scan the QRIS on the invoice with any e-wallet or banking app. I'll confirm here as soon as it's paid, and we pack it ${shipDay(now, lang)}.`,
              ),
            );
          } else if (order.payment === "transfer") {
            lines.push(
              t(
                `Pesanan *${order.code}* sudah dibuat 🎉 Mohon transfer tepat *${rupiah(order.total)}* (3 digit terakhir adalah kode unik, supaya pembayaran Kakak terverifikasi otomatis).`,
                `Order *${order.code}* is placed 🎉 Please transfer exactly *${rupiah(order.total)}* (the last 3 digits are a unique code so your payment is matched automatically).`,
              ),
            );
          } else {
            lines.push(
              t(
                `Pesanan *${order.code}* sudah dicatat 🎉 Bayar *${rupiah(order.total)}* tunai ke kurir saat paket tiba. Kami kirim ${shipDay(now, lang)}.`,
                `Order *${order.code}* is confirmed 🎉 Pay *${rupiah(order.total)}* in cash when it arrives. We ship ${shipDay(now, lang)}.`,
              ),
            );
          }
          break;
        }
        switch (result.problem) {
          case "empty":
            lines.push(t("Keranjangnya masih kosong, Kak. Mau pesan apa? Contoh: *“mau 2 bergo hitam”*.", "Your cart is empty. What would you like? E.g. *“2 black bergo”*."));
            buttons = startButtons(lang).slice(0, 1);
            break;
          case "need_name":
            lines.push(t("Siap diproses! Boleh tahu *nama penerima*, Kak?", "Let's wrap it up! What's the *recipient's name*?"));
            break;
          case "need_address":
            lines.push(
              conv.customer.city
                ? t(`Siap, kirim ke ${cityLabel(conv.customer.city)}. Alamat lengkapnya di mana, Kak? (jalan, nomor rumah, kecamatan) 🏠`, `Got it, ${cityLabel(conv.customer.city)}. What's the full address? (street, number, district) 🏠`)
                : t(`Terima kasih, Kak ${conv.customer.name}. Sekarang *alamat lengkap*-nya ya (jalan, kecamatan, kota) 🏠`, `Thanks, ${conv.customer.name}. Now the *full address*, please (street, district, city) 🏠`),
            );
            break;
          case "need_city":
            lines.push(t("Alamatnya di *kota/kabupaten* apa, Kak?", "Which *city* is that in?"));
            break;
          case "need_payment": {
            const q = quote(conv.cart, findCity(normalize(conv.customer.city || ""))?.zone, world.settings);
            const discount = q.discount ? t(` Sudah termasuk diskon reseller ${rupiah(q.discount)} 🎁.`, ` Includes a ${rupiah(q.discount)} reseller discount 🎁.`) : "";
            lines.push(
              t(
                `Ini ringkasan pesanannya, Kak. Total *${rupiah(q.total)}*${q.shipping === 0 ? " (gratis ongkir 🎉)" : ""}.${discount}\n\nMau bayar pakai apa?`,
                `Here's your order summary. Total *${rupiah(q.total)}*${q.shipping === 0 ? " (free shipping 🎉)" : ""}.${discount}\n\nHow would you like to pay?`,
              ),
            );
            buttons = paymentButtons(conv, world, lang);
            break;
          }
          case "cod_area":
            lines.push(t("Maaf Kak, COD hanya untuk Malang Raya. Untuk kota Kakak bisa pakai QRIS atau transfer bank, ya.", "Sorry, COD is for Greater Malang only. You can pay with QRIS or bank transfer."));
            buttons = paymentButtons(conv, world, lang);
            break;
          case "cod_off":
            lines.push(t("Maaf Kak, COD sedang tidak tersedia. Bisa pakai QRIS atau transfer bank, ya.", "Sorry, COD is paused right now. You can pay with QRIS or bank transfer."));
            buttons = paymentButtons(conv, world, lang);
            break;
          case "stock": {
            const [productId, variant] = (result.detail || "").split("|");
            lines.push(t(`Maaf Kak, stok ${itemLabel(productId!, variant)} baru saja berkurang. Boleh dicek ulang jumlahnya?`, `Sorry, ${itemLabel(productId!, variant)} just ran low. Could you check the quantity again?`));
            break;
          }
        }
        break;
      }

      case "track": {
        const order = result.code ? world.orders.find((o) => o.code === result.code) : undefined;
        if (!order) {
          lines.push(t("Saya belum menemukan pesanan itu, Kak. Boleh kirim kode pesanannya (contoh: RH-7K2P)?", "I can't find that order yet. Could you send the order code (e.g. RH-7K2P)?"));
          break;
        }
        const status = {
          awaiting: t("menunggu pembayaran", "waiting for payment"),
          paid: t("sudah dibayar dan masuk antrean kemas", "paid and queued for packing"),
          packed: t("sedang dikemas", "being packed"),
          shipped: t(`sudah dikirim, resi *${order.resi}*`, `shipped, tracking number *${order.resi}*`),
          cancelled: t("dibatalkan karena pembayaran belum kami terima", "cancelled because the payment didn't arrive"),
        }[order.status];
        lines.push(t(`Pesanan *${order.code}* atas nama ${order.name}: ${status}.`, `Order *${order.code}* for ${order.name}: ${status}.`));
        break;
      }

      case "paid": {
        if (result.waiting) {
          lines.push(
            t(
              `Saya cek dulu ya, Kak 🔎 Pembayaran untuk *${result.code}* belum terbaca di sistem. Kalau sudah scan atau transfer, biasanya masuk kurang dari satu menit dan saya langsung kabari di sini. Tagihannya saya kirim lagi di bawah.`,
              `Let me check 🔎 The payment for *${result.code}* hasn't reached our system yet. Once you scan or transfer it usually shows up within a minute, and I'll confirm right here. Here's the invoice again.`,
            ),
          );
          break;
        }
        if (!result.ok) {
          lines.push(
            t(
              "Saya belum menemukan tagihan yang menunggu pembayaran di chat ini, Kak 🙏 Kalau pesanannya dibuat dari nomor lain, kirim kode pesanannya (contoh: RH-7K2P), ya.",
              "I can't find an unpaid invoice in this chat 🙏 If the order was placed from another number, send me its code (e.g. RH-7K2P).",
            ),
          );
          break;
        }
        lines.push(t(`Pembayaran *${result.code}* sudah kami terima, Kak 🙏 Statusnya ada di bawah.`, `We already have the payment for *${result.code}* 🙏 Its status is below.`));
        break;
      }

      case "handoff": {
        const later = isAfterHours(now);
        lines.push(
          later
            ? t(
                `Baik, Kak. Chat ini sudah saya tandai untuk *Kak ${store.owner}* (admin). Admin online lagi pukul 0${store.adminHours.open}.00 WIB dan akan langsung membalas di sini 🙏`,
                `Sure. I've flagged this chat for *${store.owner}*, our admin. She's back at 0${store.adminHours.open}:00 WIB and will reply right here 🙏`,
              )
            : t(
                `Baik, Kak. Chat ini saya teruskan ke *Kak ${store.owner}* (admin), mohon ditunggu sebentar ya 🙏`,
                `Sure. I'm passing this chat to *${store.owner}*, our admin. She'll be with you shortly 🙏`,
              ),
        );
        break;
      }
    }
  }
  const at = lines.indexOf(ADDED);
  if (at >= 0) lines[at] = t(`Siap, ${list(added, lang)} masuk keranjang ✨`, `Done, ${list(added, lang)} added to your cart ✨`);
  return { lines, buttons };
}

/** Nudges after an item lands in the cart: the reseller price, and an inner for a shawl. */
function nudge(conv: Conv, world: World, lang: Lang): string | undefined {
  const t = say(lang);
  if (!conv.cart.length) return undefined;
  const q = quote(conv.cart, undefined, world.settings);
  if (world.settings.reseller && q.discount) return t(`Harga reseller aktif: hemat *${rupiah(q.discount)}* (diskon 15%) 🎁`, `Reseller price unlocked: you save *${rupiah(q.discount)}* (15% off) 🎁`);
  if (world.settings.reseller && q.pieces >= store.resellerMin - 4) {
    const more = store.resellerMin - q.pieces;
    return t(`Psst, tambah *${more} pcs* lagi untuk dapat harga reseller (diskon 15%).`, `Psst, add *${more} more* to unlock the reseller price (15% off).`);
  }
  return t(`Subtotal ${rupiah(q.subtotal)}. Mau tambah lagi atau langsung checkout?`, `Subtotal ${rupiah(q.subtotal)}. Anything else, or shall we check out?`);
}

/** The whole quick-mode turn: read the message, apply it, write the reply. */
export function quickTurn(text: string, conv: Conv, world: World, now: number, uiLang: Lang): Turn {
  const lang = detectLang(text) ?? conv.lang ?? uiLang;
  const t = say(lang);
  const plan = interpret(text, conv, world);
  const base: Conv = {
    ...conv,
    lang,
    ...(plan.pending === null ? { pending: undefined } : plan.pending ? { pending: plan.pending } : {}),
  };
  const applied = apply(base, world, plan.actions, now);
  let { conv: c } = applied;
  const { world: w, results } = applied;
  const cards: Card[] = [...applied.cards];
  const { lines, buttons: resultButtons } = describe(results, c, w, lang, now);
  let buttons = resultButtons;

  switch (plan.intent.kind) {
    case "greet": {
      const hour = wibHour(now);
      const greeting = hour < 11 ? t("Selamat pagi", "Good morning") : hour < 15 ? t("Selamat siang", "Good afternoon") : hour < 18 ? t("Selamat sore", "Good afternoon") : t("Selamat malam", "Good evening");
      lines.push(
        t(
          `${greeting}, Kak! 👋 Selamat datang di *Rinai Hijab*. Saya *Sigap*, asisten otomatis yang siap bantu 24 jam: cek stok dan warna, hitung ongkir, sampai buat pesanan. Ada yang bisa dibantu?`,
          `${greeting}! 👋 Welcome to *Rinai Hijab*. I'm *Sigap*, the shop's assistant, here 24/7: stock and colours, shipping costs, and placing your order. How can I help?`,
        ),
      );
      buttons = startButtons(lang);
      break;
    }
    case "thanks":
      lines.push(t("Sama-sama, Kak! Kalau butuh apa-apa, chat saja kapan pun, saya siap 24 jam 🤍", "You're welcome! Message anytime, I'm here 24/7 🤍"));
      break;
    case "howto":
      lines.push(
        t(
          "Mudah, Kak, semuanya bisa lewat chat ini:\n1. Tulis produk, warna, dan jumlah, misalnya *“mau 2 pashmina ceruty sage”*\n2. Ketik *checkout*, lalu isi nama dan alamat\n3. Pilih QRIS atau transfer, tagihan langsung muncul\n\nPembayaran terverifikasi otomatis, resi dikirim di sini juga.",
          "Easy, all in this chat:\n1. Type the product, colour and quantity, e.g. *“2 ceruty shawls in sage”*\n2. Type *checkout*, then your name and address\n3. Pick QRIS or bank transfer and the invoice appears\n\nPayments are verified automatically and the tracking number comes here too.",
        ),
      );
      buttons = startButtons(lang).slice(0, 1);
      break;
    case "faq":
      // The answer to a custom request already says the admin takes over.
      if (results.some((result) => result.kind === "handoff" || result.kind === "show")) lines.length = 0;
      {
        const shown = results.find((result) => result.kind === "show" && result.product);
        const product = shown && shown.kind === "show" ? findProduct(shown.product!) : undefined;
        if (product && plan.intent.faq.id === "size") lines.push(t(`Ukuran *${product.name}*: ${product.specs.id}.`, `*${product.name}* sizing: ${product.specs.en}.`));
        else lines.push(faqAnswer(plan.intent.faq, w.settings, lang));
      }
      if (plan.intent.faq.id === "reseller") buttons = startButtons(lang).slice(0, 1);
      break;
    case "cart":
      if (c.cart.length) {
        const q = quote(c.cart, c.customer.city ? findCity(normalize(c.customer.city))?.zone : undefined, w.settings);
        cards.push({ type: "cart", lines: c.cart.map((line) => ({ ...line, price: findProduct(line.product)!.price })), quote: q, ...(c.customer.city ? { city: c.customer.city } : {}) });
        lines.push(t("Ini isi keranjang Kakak 👇", "Here's your cart 👇"));
        buttons = cartButtons(c, lang);
      } else {
        lines.push(t("Keranjangnya masih kosong, Kak.", "Your cart is empty."));
        buttons = startButtons(lang).slice(0, 1);
      }
      break;
    case "ask-city":
      lines.push(t("Mau dikirim ke kota mana, Kak?", "Which city should we ship to?"));
      buttons = [
        { label: "Surabaya", text: t("Ongkir ke Surabaya", "Shipping to Surabaya") },
        { label: "Jakarta", text: t("Ongkir ke Jakarta", "Shipping to Jakarta") },
        { label: "Medan", text: t("Ongkir ke Medan", "Shipping to Medan") },
      ];
      break;
    case "ask-colour": {
      const product = findProduct(plan.intent.product)!;
      const ready = (plan.intent.sizes ?? product.variants.map((v) => v.name)).filter((name) => stockOf(w.stock, product.id, name) > 0);
      c = { ...c, pending: { kind: "colour", product: product.id, qty: plan.intent.qty, ...(plan.intent.sizes ? { options: plan.intent.sizes } : {}) } };
      if (plan.intent.sizes?.length) {
        lines.push(t(`${product.name} ukuran apa, Kak? Yang ready: ${list(ready, lang)}.`, `Which size for the ${product.name}? In stock: ${list(ready, lang)}.`));
      } else {
        lines.push(t(`Siap! *${product.name}* mau warna apa, Kak?`, `Sure! Which colour for the *${product.name}*?`));
        cards.push({ type: "product", id: product.id, stock: Object.fromEntries(product.variants.map((v) => [v.name, stockOf(w.stock, product.id, v.name)])) });
      }
      const qty = plan.intent.qty;
      buttons = ready.slice(0, 3).map((name) => ({ label: name, text: `${qty} ${product.short} ${name.replace(" · ", " ")}` }));
      break;
    }
    case "fallback":
      lines.push(
        t(
          "Maaf Kak, saya belum menangkap maksudnya 🙏 Saya bisa bantu cek stok dan warna, hitung ongkir, atau buat pesanan. Kalau mau ngobrol dengan admin, ketik *admin*.",
          "Sorry, I didn't quite catch that 🙏 I can check stock and colours, work out shipping, or place an order. To talk to a person, type *admin*.",
        ),
      );
      buttons = startButtons(lang);
      break;
    case "actions":
      break;
  }

  // After something lands in the cart: show it and suggest the next step.
  if (results.some((result) => result.kind === "add" && result.ok)) {
    const q = quote(c.cart, c.customer.city ? findCity(normalize(c.customer.city))?.zone : undefined, w.settings);
    cards.push({ type: "cart", lines: c.cart.map((line) => ({ ...line, price: findProduct(line.product)!.price })), quote: q, ...(c.customer.city ? { city: c.customer.city } : {}) });
    const extra = nudge(c, w, lang);
    if (extra) lines.push(extra);
    if (!buttons.length) buttons = cartButtons(c, lang);
  }
  if (!buttons.length && c.cart.length && results.some((result) => result.kind === "show" || result.kind === "shipping")) buttons = cartButtons(c, lang).slice(0, 1);

  return { conv: c, world: w, results, cards, text: lines.join("\n\n") || t("Siap, Kak.", "Okay."), buttons };
}

/** The language a payment label is written in. */
export function paymentName(payment: Payment, lang: Lang): string {
  return paymentLabel[payment][lang];
}

/** Product names quick to read in a prompt or a test. */
export const productIds = products.map((product) => product.id);

/**
 * A language-model turn: its reply text, with its proposed actions applied by the
 * engine. When an action does not go through (sold out, missing address...), or an
 * order is created, the engine's own sentences replace the model's, so the
 * customer never reads a promise the shop cannot keep.
 */
export function aiTurn(reply: string, actions: Action[], text: string, conv: Conv, world: World, now: number, uiLang: Lang): Turn {
  const lang = detectLang(text) ?? conv.lang ?? uiLang;
  // Smaller fallback models sometimes answer a city in words only. The city is plain to read, so record it here.
  const named = findCity(normalize(text));
  const cityHandled = actions.some((action) => action.type === "shipping" || (action.type === "customer" && action.city));
  if (named && !cityHandled && named.key !== conv.customer.city) actions = [{ type: "shipping", city: named.key }, ...actions];
  const applied = apply({ ...conv, lang, pending: undefined }, world, actions, now);
  const { conv: c, world: w, results } = applied;
  const cards: Card[] = [...applied.cards];
  const failed = results.filter((result) => "ok" in result && result.ok === false);
  const decisive = results.filter((result) => (result.kind === "checkout" || result.kind === "paid") && result.ok);
  const all = describe(results, c, w, lang, now);
  let out = reply;
  if (failed.length) out = describe(failed, c, w, lang, now).lines.join("\n\n");
  else if (decisive.length) out = describe(decisive, c, w, lang, now).lines.join("\n\n");
  let buttons = all.buttons;
  if (results.some((result) => result.kind === "add" && result.ok)) {
    const q = quote(c.cart, c.customer.city ? findCity(normalize(c.customer.city))?.zone : undefined, w.settings);
    if (!cards.some((card) => card.type === "cart")) cards.push({ type: "cart", lines: c.cart.map((line) => ({ ...line, price: findProduct(line.product)!.price })), quote: q, ...(c.customer.city ? { city: c.customer.city } : {}) });
    if (!buttons.length) buttons = cartButtons(c, lang);
  }
  // The model asked for the next detail itself; keep the stage in step so a one-word answer is read right.
  let stage = c.stage;
  if (!failed.length && !decisive.length && c.cart.length && results.some((result) => result.kind === "customer")) {
    stage = !c.customer.name ? "name" : !c.customer.address ? "address" : "payment";
  }
  if (stage === "payment" && !buttons.length && c.cart.length) buttons = paymentButtons(c, w, lang);
  return { conv: { ...c, stage }, world: w, results, cards, text: out, buttons };
}
