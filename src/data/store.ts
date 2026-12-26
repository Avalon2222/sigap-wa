/**
 * Everything about the fictional shop the assistant may say: hours, policies,
 * shipping zones and the answers to common questions.
 */

export const store = {
  name: "Rinai Hijab",
  assistant: "Sigap",
  owner: "Rani",
  city: "Malang",
  address: { id: "Jl. Bunga Lili No. 8, Lowokwaru, Malang (toko dan gudang, fiktif)", en: "Jl. Bunga Lili No. 8, Lowokwaru, Malang (shop and warehouse, fictional)" },
  /** Hours the owner answers chats herself, WIB. */
  adminHours: { open: 8, close: 21 },
  /** Orders paid before this hour ship the same day. */
  shipCutoff: 15,
  /** Prices drop 15% from this many pieces per order (reseller price). */
  resellerMin: 12,
  resellerDiscount: 0.15,
  /** Free shipping to Java from this order value, when the setting is on. */
  freeShippingMin: 250_000,
  /** A transfer gets a unique code of 1 to 3 digits so the payment can be matched. */
  codePrefix: "RH",
} as const;

export type Settings = {
  cod: boolean;
  freeShipping: boolean;
  reseller: boolean;
};

export const defaultSettings: Settings = { cod: true, freeShipping: true, reseller: true };

/* ---------- shipping ---------- */

export type ZoneId = "malang" | "jatim" | "jawa" | "balinusa" | "sumatra" | "kalimantan" | "sulawesi" | "timur";

export type Zone = {
  id: ZoneId;
  label: { id: string; en: string };
  /** Rupiah per started kilogram. */
  perKg: number;
  days: [number, number];
  /** Counts as Java for free shipping. */
  java: boolean;
  cities: string[];
};

export const zones: Zone[] = [
  { id: "malang", label: { id: "Malang Raya", en: "Greater Malang" }, perKg: 8_000, days: [1, 1], java: true, cities: ["malang", "batu", "kepanjen", "singosari", "lawang", "dau", "karangploso"] },
  {
    id: "jatim",
    label: { id: "Jawa Timur", en: "East Java" },
    perKg: 12_000,
    days: [1, 2],
    java: true,
    cities: ["surabaya", "sidoarjo", "pasuruan", "probolinggo", "jember", "banyuwangi", "kediri", "blitar", "madiun", "mojokerto", "gresik", "lamongan", "tuban", "bojonegoro", "lumajang", "tulungagung", "ponorogo", "ngawi", "nganjuk", "jombang", "bangkalan", "sumenep", "pamekasan", "situbondo", "bondowoso", "trenggalek", "pacitan", "magetan"],
  },
  {
    id: "jawa",
    label: { id: "Pulau Jawa", en: "Java" },
    perKg: 16_000,
    days: [2, 3],
    java: true,
    cities: ["jakarta", "jakarta selatan", "jakarta timur", "jakarta barat", "jakarta utara", "jakarta pusat", "bogor", "depok", "tangerang", "tangerang selatan", "bekasi", "bandung", "cimahi", "cirebon", "tasikmalaya", "garut", "sukabumi", "karawang", "purwakarta", "serang", "cilegon", "semarang", "solo", "surakarta", "yogyakarta", "jogja", "jogjakarta", "sleman", "bantul", "magelang", "salatiga", "pekalongan", "tegal", "purwokerto", "kudus", "klaten", "cilacap"],
  },
  { id: "balinusa", label: { id: "Bali & Nusa Tenggara", en: "Bali & Nusa Tenggara" }, perKg: 22_000, days: [2, 4], java: false, cities: ["denpasar", "bali", "badung", "gianyar", "singaraja", "mataram", "lombok", "bima", "kupang", "sumbawa", "labuan bajo", "ende"] },
  {
    id: "sumatra",
    label: { id: "Sumatra", en: "Sumatra" },
    perKg: 28_000,
    days: [3, 5],
    java: false,
    cities: ["medan", "palembang", "padang", "pekanbaru", "bandar lampung", "lampung", "jambi", "bengkulu", "banda aceh", "aceh", "batam", "tanjung pinang", "pangkal pinang", "bukittinggi", "binjai", "pematangsiantar", "lubuklinggau", "dumai"],
  },
  { id: "kalimantan", label: { id: "Kalimantan", en: "Kalimantan" }, perKg: 32_000, days: [3, 5], java: false, cities: ["balikpapan", "samarinda", "banjarmasin", "banjarbaru", "pontianak", "palangka raya", "palangkaraya", "tarakan", "singkawang", "bontang", "nunukan", "ikn", "nusantara"] },
  { id: "sulawesi", label: { id: "Sulawesi", en: "Sulawesi" }, perKg: 35_000, days: [3, 6], java: false, cities: ["makassar", "manado", "palu", "kendari", "gorontalo", "bitung", "parepare", "palopo", "mamuju", "bau bau", "baubau"] },
  { id: "timur", label: { id: "Maluku & Papua", en: "Maluku & Papua" }, perKg: 55_000, days: [5, 9], java: false, cities: ["ambon", "ternate", "jayapura", "sorong", "merauke", "manokwari", "timika", "tual", "nabire", "biak"] },
];

/** The neat, capitalised name of a city key, e.g. "bandar lampung" -> "Bandar Lampung". */
export function cityLabel(key: string): string {
  const special: Record<string, string> = { jogja: "Jogja", ikn: "IKN", "bau bau": "Baubau" };
  return special[key] ?? key.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

/* ---------- payments ---------- */

export type Payment = "qris" | "transfer" | "cod";

export const paymentLabel: Record<Payment, { id: string; en: string }> = {
  qris: { id: "QRIS", en: "QRIS" },
  transfer: { id: "Transfer bank", en: "Bank transfer" },
  cod: { id: "COD (bayar di tempat)", en: "COD (cash on delivery)" },
};

/* ---------- common questions ---------- */

export type FaqId = "hours" | "location" | "cod" | "returns" | "reseller" | "size" | "care" | "shipping-time" | "payment" | "custom" | "discount";

export type Faq = { id: FaqId; keywords: string[]; answer: { id: string; en: string } };

export const faqs: Faq[] = [
  {
    id: "hours",
    keywords: ["jam buka", "jam berapa", "buka jam", "tutup jam", "jam operasional", "admin online", "opening hours", "open hours", "what time", "are you open", "jam kerja", "libur"],
    answer: {
      id: "Chat dibalas 24 jam oleh asisten otomatis. Admin kami, Kak Rani, online pukul 08.00–21.00 WIB setiap hari. Toko offline di Malang buka 09.00–17.00, Minggu tutup.",
      en: "Chats are answered 24/7 by our automatic assistant. Our admin, Rani, is online 08:00–21:00 WIB every day. The Malang shop is open 09:00–17:00, closed on Sundays.",
    },
  },
  {
    id: "location",
    keywords: ["alamat", "lokasi", "dimana", "di mana", "toko offline", "bisa datang", "maps", "address", "where are you", "location", "ambil sendiri", "pickup"],
    answer: {
      id: "Toko dan gudang kami ada di Jl. Bunga Lili No. 8, Lowokwaru, Malang (alamat fiktif untuk demo). Pesanan juga bisa diambil sendiri di sana.",
      en: "Our shop and warehouse are at Jl. Bunga Lili No. 8, Lowokwaru, Malang (a fictional address for this demo). You can also pick up orders there.",
    },
  },
  {
    id: "cod",
    keywords: ["cod", "bayar di tempat", "bayar ditempat", "cash on delivery"],
    answer: {
      id: "COD tersedia khusus area Malang Raya, Kak. Untuk luar Malang, pembayaran lewat QRIS atau transfer bank.",
      en: "Cash on delivery is available in Greater Malang only. Outside Malang you can pay with QRIS or bank transfer.",
    },
  },
  {
    id: "returns",
    keywords: ["retur", "tukar", "return", "exchange", "refund", "salah kirim", "cacat", "rusak", "kembalikan", "garansi"],
    answer: {
      id: "Tukar warna atau ukuran bisa dalam 3 hari setelah paket diterima, selama label masih terpasang. Untuk barang cacat atau salah kirim, ongkir kembali kami tanggung. Mohon sertakan video unboxing, ya.",
      en: "You can exchange colour or size within 3 days of delivery while the tag is still on. For defects or wrong items we cover the return shipping. Please keep an unboxing video.",
    },
  },
  {
    id: "reseller",
    keywords: ["reseller", "grosir", "dropship", "agen", "partai", "kodian", "wholesale", "borong", "jual lagi"],
    answer: {
      id: "Harga reseller otomatis berlaku untuk pembelian 12 pcs atau lebih per pesanan (boleh campur produk dan warna): diskon 15%. Dropship juga bisa, nama pengirim memakai nama toko Kakak.",
      en: "Reseller pricing applies automatically from 12 pieces per order (mix and match allowed): 15% off. Dropshipping is welcome too, with your shop name as the sender.",
    },
  },
  {
    id: "size",
    keywords: ["ukuran", "size", "panjang", "lebar", "dimensi", "lingkar dada", "ld", "muat", "cm", "bb ", "berat badan"],
    answer: {
      id: "Pashmina Ceruty 75 × 180 cm, Pashmina Kaos 70 × 175 cm, segi empat 110–115 cm. Gamis Linen Senja: M lingkar dada 100 cm, L 106 cm, XL 112 cm, panjang 138 cm.",
      en: "Ceruty shawl 75 × 180 cm, jersey shawl 70 × 175 cm, squares 110–115 cm. Senja linen dress: M bust 100 cm, L 106 cm, XL 112 cm, length 138 cm.",
    },
  },
  {
    id: "care",
    keywords: ["cuci", "setrika", "luntur", "perawatan", "wash", "iron", "care", "kusut"],
    answer: {
      id: "Sebaiknya dicuci tangan dengan air dingin, jangan diperas kuat, dan dijemur di tempat teduh. Ceruty dan voal disetrika suhu rendah; pashmina kaos tidak perlu disetrika.",
      en: "Hand wash in cold water, do not wring hard, and dry in the shade. Iron chiffon and voile on low heat; the jersey shawl needs no ironing.",
    },
  },
  {
    id: "shipping-time",
    keywords: ["kapan dikirim", "kapan sampai", "dikirim kapan", "berapa lama", "pengiriman", "ekspedisi", "kurir", "resi", "when will", "how long", "delivery time", "same day"],
    answer: {
      id: "Pesanan yang dibayar sebelum pukul 15.00 WIB dikirim di hari yang sama (Senin–Sabtu). Lama perjalanan tergantung kota, bisa dicek dengan mengetik nama kota tujuan.",
      en: "Orders paid before 15:00 WIB ship the same day (Monday–Saturday). Delivery time depends on the city; just type your city to check.",
    },
  },
  {
    id: "payment",
    keywords: ["bayar", "pembayaran", "transfer", "rekening", "qris", "e wallet", "ewallet", "gopay", "ovo", "dana", "shopeepay", "payment", "pay"],
    answer: {
      id: "Pembayaran bisa lewat QRIS (semua e-wallet dan m-banking) atau transfer bank. COD khusus Malang Raya. Setelah pesanan dibuat, Kakak langsung menerima tagihan di chat ini.",
      en: "You can pay with QRIS (any e-wallet or banking app) or bank transfer. COD is for Greater Malang only. Once the order is made, the invoice appears right here in the chat.",
    },
  },
  {
    id: "discount",
    keywords: ["nego", "bisa kurang", "boleh kurang", "kurangin", "kurangi harga", "diskon", "potongan", "promo", "murahin", "harga pas", "gratis ongkir", "bebas ongkir", "free ongkir", "discount", "cheaper", "best price", "any deal", "voucher", "free shipping"],
    answer: {
      id: "Harganya sudah harga pas dan sama untuk semua pelanggan, Kak 🙏",
      en: "Our prices are fixed and the same for every customer, sorry 🙏",
    },
  },
  {
    id: "custom",
    keywords: ["sablon", "bordir", "custom", "seragam", "logo", "pengajian", "souvenir", "seserahan", "embroider", "embroidery", "embroidered", "uniform", "uniforms", "bulk order", "gift set", "screen printing"],
    answer: {
      id: "Pesanan seragam, bordir nama, atau paket seserahan bisa, Kak. Detail desainnya akan dibantu langsung oleh Kak Rani, jadi chat ini saya teruskan ke admin, ya.",
      en: "Uniform orders, name embroidery and gift sets are possible. Rani will help with the design details herself, so I will pass this chat to the admin.",
    },
  },
];
