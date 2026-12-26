import { rupiah, shipDay, zoneById } from "./engine.ts";
import type { Lang, Msg, Order } from "./types.ts";

/**
 * The message the customer receives when the payment system or the owner moves
 * an order along. In a real setup these are WhatsApp template messages.
 */
export function notifyStatus(order: Order, lang: Lang, at: number): Msg | undefined {
  const id = lang === "id";
  const first = order.name.split(" ")[0];
  const zone = zoneById(order.zone);
  const eta = zone ? (zone.days[0] === zone.days[1] ? `${zone.days[0]}` : `${zone.days[0]}–${zone.days[1]}`) : "";
  let text: string;
  if (order.status === "paid") {
    text = id
      ? `Pembayaran pesanan *${order.code}* sudah masuk dan terverifikasi otomatis ✅ Terima kasih, Kak ${first}! Pesanan dikemas ${shipDay(at, "id")}, nomor resi saya kirim di chat ini.`
      : `Payment for *${order.code}* received and verified automatically ✅ Thank you, ${first}! We pack it ${shipDay(at, "en")} and I'll send the tracking number here.`;
  } else if (order.status === "packed") {
    text = id ? `Halo Kak ${first}, pesanan *${order.code}* sedang dikemas 📦 Sebentar lagi berangkat!` : `Hi ${first}, order *${order.code}* is being packed 📦 It'll be on its way soon!`;
  } else if (order.status === "shipped") {
    text = id
      ? `Pesanan *${order.code}* sudah dikirim 🚚\nNo. resi: *${order.resi}* (kurir reguler)\nEstimasi tiba ${eta} hari. Terima kasih sudah belanja di Rinai Hijab 🤍`
      : `Order *${order.code}* has shipped 🚚\nTracking no.: *${order.resi}* (regular courier)\nExpected in ${eta} day${eta === "1" ? "" : "s"}. Thank you for shopping with Rinai Hijab 🤍`;
  } else if (order.status === "cancelled") {
    text = id
      ? `Halo Kak ${first}, pesanan *${order.code}* kami batalkan karena pembayarannya belum kami terima 🙏 Kalau masih berminat, tinggal chat lagi di sini, ya.`
      : `Hi ${first}, we've cancelled order *${order.code}* because the payment didn't arrive 🙏 If you'd still like it, just message us here.`;
    return { id: `n-${order.code}-cancelled`, from: "bot", text, at, mode: "quick" };
  } else return undefined;
  return { id: `n-${order.code}-${order.status}`, from: "bot", text, at, cards: [{ type: "status", code: order.code, status: order.status }], mode: "quick" };
}

/** A friendly nudge for an invoice that is still open, sent when the owner asks for it. */
export function reminderMsg(order: Order, lang: Lang, at: number): Msg {
  const first = order.name.split(" ")[0];
  const text =
    lang === "id"
      ? `Halo Kak ${first} 👋 Pesanan *${order.code}* senilai *${rupiah(order.total)}* masih kami simpan. Tagihannya saya kirim lagi di bawah, ya. Kalau ada kendala saat membayar, kabari saja.`
      : `Hi ${first} 👋 We're still holding order *${order.code}* (*${rupiah(order.total)}*) for you. Here's the invoice again. If anything is in the way of paying, just let us know.`;
  return { id: `r-${order.code}-${at}`, from: "bot", text, at, cards: [{ type: "invoice", code: order.code }], mode: "quick" };
}
