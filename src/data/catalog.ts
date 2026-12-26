/**
 * The catalog of Rinai Hijab, a fictional modest-wear shop in Malang.
 * Every answer about products, prices and stock in the demo is read from here.
 */

export type Variant = {
  /** Shown to customers and used in orders, e.g. "Sage" or "Sage · M". */
  name: string;
  /** Fabric colour: the swatch dot, and the backdrop while the photo loads. */
  hex: string;
  /** Opening stock of the demo. */
  stock: number;
  /** Extra words customers use for this colour. */
  aliases?: string[];
  /** Printed fabric. */
  motif?: "leaf" | "drizzle" | "flower";
};

export type Product = {
  id: string;
  name: string;
  short: string;
  category: "pashmina" | "instan" | "segi-empat" | "khimar" | "gamis" | "aksesori";
  price: number;
  /** Grams, for the shipping estimate. */
  weight: number;
  /** Words customers use for this product, already lowercase. */
  aliases: string[];
  desc: { id: string; en: string };
  specs: { id: string; en: string };
  variants: Variant[];
  /** Restock date shown when a colour is sold out. */
  restock?: { id: string; en: string };
};

export const products: Product[] = [
  {
    id: "pashmina-ceruty",
    name: "Pashmina Ceruty Babydoll",
    short: "Pashmina Ceruty",
    category: "pashmina",
    price: 45_000,
    weight: 150,
    aliases: ["pashmina ceruty", "ceruty babydoll", "ceruty", "babydoll", "pashmina babydoll"],
    desc: {
      id: "Pashmina paling laris. Jatuh, ringan, tidak menerawang, dan tidak licin dipakai seharian.",
      en: "Our best seller. Drapes well, light, not see-through and does not slip all day.",
    },
    specs: { id: "75 × 180 cm · ceruty babydoll premium", en: "75 × 180 cm · premium babydoll chiffon" },
    variants: [
      { name: "Sage", hex: "#9caf88", stock: 14, aliases: ["hijau sage", "sage green"] },
      { name: "Dusty Pink", hex: "#d4a2a0", stock: 9, aliases: ["pink", "dusty", "dusty rose"] },
      { name: "Mocca", hex: "#a47e64", stock: 21, aliases: ["moka", "mocha", "coklat susu"] },
      { name: "Hitam", hex: "#202022", stock: 30, aliases: ["black", "item"] },
      { name: "Navy", hex: "#27304b", stock: 12, aliases: ["biru dongker", "dongker", "navy blue"] },
      { name: "Lilac", hex: "#b4a2c8", stock: 0, aliases: ["ungu muda", "lavender", "ungu"] },
    ],
    restock: { id: "Senin depan", en: "next Monday" },
  },
  {
    id: "pashmina-kaos",
    name: "Pashmina Kaos Rayon",
    short: "Pashmina Kaos",
    category: "pashmina",
    price: 39_000,
    weight: 180,
    aliases: ["pashmina kaos", "kaos rayon", "pashmina rayon", "pashmina jersey", "kaos"],
    desc: {
      id: "Adem dan melar, tidak perlu disetrika. Cocok untuk aktivitas dan olahraga ringan.",
      en: "Cool and stretchy, no ironing needed. Great for errands and light exercise.",
    },
    specs: { id: "70 × 175 cm · rayon spandex", en: "70 × 175 cm · rayon spandex" },
    variants: [
      { name: "Hitam", hex: "#202022", stock: 25, aliases: ["black", "item"] },
      { name: "Abu Misty", hex: "#a8acb0", stock: 11, aliases: ["abu", "abu abu", "grey", "gray", "misty"] },
      { name: "Milo", hex: "#8a6d5a", stock: 6, aliases: ["coklat", "brown"] },
      { name: "Mustard", hex: "#c99a3a", stock: 3, aliases: ["kuning", "yellow"] },
    ],
  },
  {
    id: "bergo-jersey",
    name: "Bergo Instan Jersey",
    short: "Bergo Jersey",
    category: "instan",
    price: 55_000,
    weight: 200,
    aliases: ["bergo", "bergo instan", "jilbab instan", "hijab instan", "kerudung instan", "instan", "instant"],
    desc: {
      id: "Tinggal pakai, pet antem dan tidak mudah kusut. Favorit untuk kuliah dan kerja.",
      en: "Slip on and go, with a firm brim that keeps its shape. A campus and office favourite.",
    },
    specs: { id: "Jersey premium · pet antem · menutup dada", en: "Premium jersey · firm brim · chest length" },
    variants: [
      { name: "Hitam", hex: "#202022", stock: 18, aliases: ["black", "item"] },
      { name: "Navy", hex: "#27304b", stock: 9, aliases: ["biru dongker", "dongker", "navy blue"] },
      { name: "Maroon", hex: "#6c2333", stock: 4, aliases: ["merah marun", "marun", "merah", "red"] },
      { name: "Army", hex: "#5a6240", stock: 0, aliases: ["hijau army", "hijau tua", "olive"] },
    ],
    restock: { id: "Kamis depan", en: "next Thursday" },
  },
  {
    id: "segi-voal",
    name: "Segi Empat Voal Motif Rinai",
    short: "Voal Motif",
    category: "segi-empat",
    price: 69_000,
    weight: 120,
    aliases: ["voal", "voal motif", "segi empat voal", "motif", "kerudung motif", "hijab motif"],
    desc: {
      id: "Motif desain sendiri, dicetak terbatas. Tegak di dahi dan mudah dibentuk.",
      en: "Our own prints in limited runs. Holds a crisp shape over the forehead.",
    },
    specs: { id: "115 × 115 cm · voal premium · jahit tepi laser", en: "115 × 115 cm · premium voile · laser-cut edge" },
    variants: [
      { name: "Motif Daun", hex: "#7f9a7c", stock: 8, motif: "leaf", aliases: ["daun", "leaf", "hijau"] },
      { name: "Motif Gerimis", hex: "#8ea3b8", stock: 5, motif: "drizzle", aliases: ["gerimis", "rinai", "biru", "drizzle"] },
      { name: "Motif Bunga Kopi", hex: "#c8a88f", stock: 2, motif: "flower", aliases: ["bunga kopi", "bunga", "flower", "coklat"] },
    ],
  },
  {
    id: "segi-paris",
    name: "Segi Empat Paris Premium",
    short: "Paris Premium",
    category: "segi-empat",
    price: 25_000,
    weight: 100,
    aliases: ["paris", "segi empat paris", "paris premium", "kerudung paris", "segi empat", "segiempat"],
    desc: {
      id: "Segi empat harian dengan harga bersahabat. Banyak dipesan untuk seragam dan seserahan.",
      en: "An everyday square at a friendly price. Popular for uniforms and wedding gift sets.",
    },
    specs: { id: "110 × 110 cm · paris zara premium", en: "110 × 110 cm · premium paris zara voile" },
    variants: [
      { name: "Putih Tulang", hex: "#efe7da", stock: 40, aliases: ["putih", "white", "broken white", "offwhite"] },
      { name: "Hitam", hex: "#202022", stock: 35, aliases: ["black", "item"] },
      { name: "Cream", hex: "#e3cfae", stock: 22, aliases: ["krem", "beige"] },
      { name: "Denim", hex: "#6b83a2", stock: 15, aliases: ["biru", "blue", "jeans"] },
      { name: "Terracotta", hex: "#b4664b", stock: 7, aliases: ["bata", "terakota", "oranye", "orange"] },
    ],
  },
  {
    id: "khimar-wolfis",
    name: "Khimar Wolfis Syar'i",
    short: "Khimar Wolfis",
    category: "khimar",
    price: 85_000,
    weight: 400,
    aliases: ["khimar", "khimar wolfis", "syari", "syar i", "jilbab syari", "wolfis"],
    desc: {
      id: "Dua lapis, panjang menutup punggung, tetap ringan dan tidak gerah.",
      en: "Two layers that cover the back, yet light and breathable.",
    },
    specs: { id: "Wolfis premium · 2 layer · panjang depan 85 cm", en: "Premium wolfis · 2 layers · 85 cm front length" },
    variants: [
      { name: "Hitam", hex: "#202022", stock: 10, aliases: ["black", "item"] },
      { name: "Taupe", hex: "#9a897a", stock: 6, aliases: ["abu coklat", "coklat", "brown"] },
      { name: "Dusty Blue", hex: "#89a0b4", stock: 3, aliases: ["biru", "blue", "biru muda"] },
    ],
  },
  {
    id: "gamis-linen",
    name: "Gamis Linen Senja",
    short: "Gamis Senja",
    category: "gamis",
    price: 189_000,
    weight: 600,
    aliases: ["gamis", "gamis linen", "gamis senja", "dress", "baju", "abaya"],
    desc: {
      id: "Linen rami yang adem, busui friendly dengan resleting depan, ada saku di kanan dan kiri.",
      en: "Breathable linen, nursing friendly with a front zip, and pockets on both sides.",
    },
    specs: { id: "Linen rami · M (LD 100) · L (LD 106) · XL (LD 112)", en: "Ramie linen · M (bust 100) · L (bust 106) · XL (bust 112)" },
    variants: [
      { name: "Sage · M", hex: "#9caf88", stock: 4, aliases: ["sage m", "hijau m"] },
      { name: "Sage · L", hex: "#9caf88", stock: 3, aliases: ["sage l", "hijau l"] },
      { name: "Sage · XL", hex: "#9caf88", stock: 0, aliases: ["sage xl", "hijau xl"] },
      { name: "Mocca · M", hex: "#a47e64", stock: 5, aliases: ["mocca m", "moka m", "coklat m"] },
      { name: "Mocca · L", hex: "#a47e64", stock: 2, aliases: ["mocca l", "moka l", "coklat l"] },
      { name: "Mocca · XL", hex: "#a47e64", stock: 1, aliases: ["mocca xl", "moka xl", "coklat xl"] },
    ],
    restock: { id: "akhir bulan", en: "the end of the month" },
  },
  {
    id: "inner-ninja",
    name: "Inner Ninja Rajut",
    short: "Inner Ninja",
    category: "aksesori",
    price: 15_000,
    weight: 50,
    aliases: ["inner", "ninja", "inner ninja", "ciput", "dalaman"],
    desc: {
      id: "Dalaman rajut yang menutup leher, rambut aman dan pashmina tidak bergeser.",
      en: "A knit under-scarf that covers the neck and keeps the shawl in place.",
    },
    specs: { id: "Rajut lembut · all size", en: "Soft knit · one size" },
    variants: [
      { name: "Hitam", hex: "#202022", stock: 50, aliases: ["black", "item"] },
      { name: "Putih", hex: "#f2efe9", stock: 30, aliases: ["white"] },
      { name: "Cream", hex: "#e3cfae", stock: 24, aliases: ["krem", "beige"] },
    ],
  },
  {
    id: "bros-magnet",
    name: "Bros Magnet Mutiara",
    short: "Bros Magnet",
    category: "aksesori",
    price: 12_000,
    weight: 20,
    aliases: ["bros", "bros magnet", "magnet", "peniti", "brooch"],
    desc: {
      id: "Tanpa jarum, jadi kain tidak bolong. Magnetnya kuat untuk pashmina tebal.",
      en: "No pins, so no holes in the fabric. Strong enough for thick shawls.",
    },
    specs: { id: "Magnet ganda · mutiara sintetis", en: "Double magnet · faux pearl" },
    variants: [
      { name: "Gold", hex: "#c9a54a", stock: 40, aliases: ["emas", "gold"] },
      { name: "Silver", hex: "#b8bcc2", stock: 28, aliases: ["perak", "silver"] },
    ],
  },
];

export function findProduct(id: string): Product | undefined {
  return products.find((product) => product.id === id);
}

export function findVariant(product: Product, name: string): Variant | undefined {
  const wanted = name.trim().toLowerCase();
  return product.variants.find((variant) => variant.name.toLowerCase() === wanted);
}

/** Opening stock as a nested map: productId -> variant name -> count. */
/** Where the photo of a colour lives. Sizes of one colour share a photo. */
export function photoPath(product: Product, variant: Variant, size: 200 | 640): string {
  const slug = variant.name.split(" · ")[0]!.toLowerCase().replace(/\s+/g, "-");
  return `/products/${product.id}/${slug}-${size}.webp`;
}

export function openingStock(): Record<string, Record<string, number>> {
  return Object.fromEntries(products.map((product) => [product.id, Object.fromEntries(product.variants.map((variant) => [variant.name, variant.stock]))]));
}
