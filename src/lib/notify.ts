import { zoneById } from "./engine.ts";
import type { Lang, Msg, Order } from "./types.ts";

/**
 * The message the customer receives when the owner moves an order along in the
 * dashboard. In a real setup this is a WhatsApp template message.
 */
export function notifyStatus(order: Order, lang: Lang, at: number): Msg | undefined {
  const id = lang === "id";
  const first = order.name.split(" ")[0];
  const zone = zoneById(order.zone);
  const eta = zone ? (zone.days[0] === zone.days[1] ? `${zone.days[0]}` : `${zone.days[0]}–${zone.days[1]}`) : "";
  let text: string;
  if (order.status === "paid") {
    text = id ? `Pembayaran pesanan *${order.code}* sudah kami terima ✅ Terima kasih, Kak ${first}!` : `We've received the payment for *${order.code}* ✅ Thank you, ${first}!`;
  } else if (order.status === "packed") {
    text = id ? `Halo Kak ${first}, pesanan *${order.code}* sedang dikemas 📦 Sebentar lagi berangkat!` : `Hi ${first}, order *${order.code}* is being packed 📦 It'll be on its way soon!`;
  } else if (order.status === "shipped") {
    text = id
      ? `Pesanan *${order.code}* sudah dikirim 🚚\nNo. resi: *${order.resi}* (kurir reguler)\nEstimasi tiba ${eta} hari. Terima kasih sudah belanja di Rinai Hijab 🤍`
      : `Order *${order.code}* has shipped 🚚\nTracking no.: *${order.resi}* (regular courier)\nExpected in ${eta} day${eta === "1" ? "" : "s"}. Thank you for shopping with Rinai Hijab 🤍`;
  } else return undefined;
  return { id: `n-${order.code}-${order.status}`, from: "bot", text, at, cards: [{ type: "status", code: order.code, status: order.status }], mode: "quick" };
}
