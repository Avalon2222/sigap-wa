import type { Lang } from "./types.ts";

/**
 * The guided demo: one customer journey in five parts. Each beat is something the
 * customer types, the moment she pays, or a step the owner takes on the dashboard,
 * with a caption that says what to notice.
 */

export type ChapterId = "ask" | "order" | "pay" | "ship" | "human";

export type OwnerStep = "pack" | "ship" | "takeover" | "reply" | "giveback";

export type Beat = { kind: "say"; text: string; cap: string } | { kind: "pay"; cap: string } | { kind: "owner"; step: OwnerStep; cap: string; text?: string };

export type Chapter = { id: ChapterId; title: string; hint: string; beats: Beat[] };

export const CHAPTER_IDS: ChapterId[] = ["ask", "order", "pay", "ship", "human"];

/** Stock the order chapter needs, so it also plays after a visitor emptied the shelf. */
export const TOUR_NEEDS: { product: string; variant: string; qty: number }[] = [
  { product: "pashmina-ceruty", variant: "Sage", qty: 2 },
  { product: "inner-ninja", variant: "Hitam", qty: 1 },
];

const id: Chapter[] = [
  {
    id: "ask",
    title: "Tanya stok",
    hint: "Dijawab dari data, bukan hafalan",
    beats: [
      { kind: "say", text: "Halo kak, pashmina ceruty sage masih ada?", cap: "Pukul berapa pun pesan masuk, Sigap membaca stok yang sebenarnya dan menjawab dalam hitungan detik." },
      { kind: "say", text: "Kalau yang lilac?", cap: "Warna yang habis dijawab apa adanya, lengkap dengan jadwal restok dan pilihan lain." },
    ],
  },
  {
    id: "order",
    title: "Pesan",
    hint: "Dari keranjang sampai tagihan",
    beats: [
      { kind: "say", text: "Mau 2 pashmina ceruty sage, sama inner ninja hitam 1", cap: "Bahasa santai dipahami. Keranjang dan subtotal dihitung oleh sistem toko." },
      { kind: "say", text: "Ongkir ke Bandung berapa?", cap: "Ongkir dihitung dari berat keranjang dan zona kota tujuan." },
      { kind: "say", text: "Checkout", cap: "Sigap meminta data yang masih kurang, satu per satu." },
      { kind: "say", text: "Laras", cap: "Nama penerima dicatat, lalu alamat diminta." },
      { kind: "say", text: "Jl. Dago Asri No. 14, Coblong, Bandung", cap: "Alamat lengkap tersimpan dan akan muncul di dashboard pemilik." },
      { kind: "say", text: "Bayar pakai QRIS", cap: "Pesanan dibuat, stok langsung berkurang, dan tagihan terkirim. Di dashboard muncul pesanan baru." },
    ],
  },
  {
    id: "pay",
    title: "Bayar",
    hint: "Lunas hanya jika dana masuk",
    beats: [
      { kind: "say", text: "Sudah bayar kak", cap: "Pengakuan saja tidak cukup. Sigap mengecek ke sistem pembayaran dan belum menemukan dana masuk." },
      { kind: "pay", cap: "Pelanggan membayar dari tagihan. Payment gateway memberi tahu toko, dan status berubah menjadi Dibayar tanpa campur tangan admin." },
    ],
  },
  {
    id: "ship",
    title: "Kemas dan kirim",
    hint: "Satu klik, pelanggan dikabari",
    beats: [
      { kind: "owner", step: "pack", cap: "Di dashboard, pemilik cukup menekan Kemas. Pelanggan langsung menerima kabar di WhatsApp." },
      { kind: "owner", step: "ship", cap: "Tombol Kirim membuat nomor resi dan mengirimkannya ke pelanggan." },
    ],
  },
  {
    id: "human",
    title: "Butuh manusia",
    hint: "Sigap tahu kapan berhenti",
    beats: [
      { kind: "say", text: "Kak, bisa bordir nama untuk seragam pengajian 30 pcs?", cap: "Permintaan di luar aturan toko tidak dijawab asal. Chat ditandai untuk admin." },
      { kind: "owner", step: "takeover", cap: "Pemilik mengambil alih dari dashboard. Selama itu Sigap diam." },
      { kind: "owner", step: "reply", text: "Bisa, Kak. Untuk 30 pcs saya siapkan penawaran dan contoh bordirnya, ya.", cap: "Balasan admin masuk ke chat yang sama. Pelanggan tidak perlu pindah nomor." },
      { kind: "owner", step: "giveback", cap: "Selesai. Chat dikembalikan dan Sigap kembali berjaga." },
    ],
  },
];

const en: Chapter[] = [
  {
    id: "ask",
    title: "Ask about stock",
    hint: "Answered from data, not memory",
    beats: [
      { kind: "say", text: "Hi! Is the ceruty shawl in sage still available?", cap: "Whatever the hour, Sigap reads the real stock and answers within seconds." },
      { kind: "say", text: "What about lilac?", cap: "A sold-out colour gets an honest answer, with the restock date and what else is available." },
    ],
  },
  {
    id: "order",
    title: "Order",
    hint: "From cart to invoice",
    beats: [
      { kind: "say", text: "I'd like 2 ceruty shawls in sage, plus 1 black inner ninja", cap: "Casual wording is understood. The cart and subtotal are computed by the shop system." },
      { kind: "say", text: "How much is shipping to Bandung?", cap: "Shipping is worked out from the cart's weight and the destination zone." },
      { kind: "say", text: "Checkout", cap: "Sigap asks for whatever is still missing, one thing at a time." },
      { kind: "say", text: "Laras", cap: "The recipient's name is saved, then the address is asked for." },
      { kind: "say", text: "Jl. Dago Asri No. 14, Coblong, Bandung", cap: "The full address is stored and will show on the owner's dashboard." },
      { kind: "say", text: "Pay with QRIS", cap: "The order is created, stock drops at once and the invoice is sent. A new order appears on the dashboard." },
    ],
  },
  {
    id: "pay",
    title: "Pay",
    hint: "Paid only when money arrives",
    beats: [
      { kind: "say", text: "I have paid", cap: "Saying so is not enough. Sigap checks the payment system and finds no money yet." },
      { kind: "pay", cap: "The customer pays from the invoice. The payment gateway tells the shop, and the status turns to Paid with no admin involved." },
    ],
  },
  {
    id: "ship",
    title: "Pack and ship",
    hint: "One click, the customer knows",
    beats: [
      { kind: "owner", step: "pack", cap: "On the dashboard the owner just presses Pack. The customer hears about it on WhatsApp right away." },
      { kind: "owner", step: "ship", cap: "The Ship button creates a tracking number and sends it to the customer." },
    ],
  },
  {
    id: "human",
    title: "A person is needed",
    hint: "Sigap knows when to stop",
    beats: [
      { kind: "say", text: "Can you embroider names on 30 uniform hijabs for our study group?", cap: "A request outside the shop's rules is not answered with a guess. The chat is flagged for the admin." },
      { kind: "owner", step: "takeover", cap: "The owner takes over from the dashboard. Sigap stays quiet meanwhile." },
      { kind: "owner", step: "reply", text: "Yes, we can. For 30 pieces I'll prepare a quote and an embroidery sample.", cap: "The admin's reply lands in the same chat. The customer does not have to switch numbers." },
      { kind: "owner", step: "giveback", cap: "Done. The chat is handed back and Sigap is on watch again." },
    ],
  },
];

export const TOUR: Record<Lang, Chapter[]> = { id, en };
