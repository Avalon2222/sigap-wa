import { openingStock } from "../data/catalog.ts";
import { defaultSettings, store } from "../data/store.ts";
import { advanceOrder, isAfterHours } from "./engine.ts";
import { notifyStatus } from "./notify.ts";
import { quickTurn } from "./quick.ts";
import type { Conv, Lang, Msg, World } from "./types.ts";

/**
 * Last night at Rinai Hijab: a few chats that came in while the shop was closed,
 * played through the same quick mode the visitor talks to. Their orders and the
 * stock they used make up the dashboard the visitor opens.
 */

type Script = {
  id: string;
  name: string;
  phone: string;
  lang: Lang;
  /** Minutes after 21:00 WIB of the night. */
  start: number;
  messages: string[];
  /** Steps the owner already took on the resulting order this morning. */
  advance?: number;
  tags?: string[];
};

const SCRIPTS: Script[] = [
  {
    id: "dinda",
    name: "Dinda Ayu",
    phone: "+62 812-5550-0147",
    lang: "id",
    start: 107,
    messages: ["kak pashmina ceruty sage ready?", "mau 2 ya kak", "checkout", "Dinda Ayu", "Jl. Setia Budi No. 21, Medan Sunggal, Medan", "qris", "sudah bayar"],
  },
  {
    id: "nadia",
    name: "Nadia",
    phone: "+62 813-5550-0233",
    lang: "id",
    start: 178,
    messages: ["bergo hitam masih ada kak?", "mau 3", "tambah 2 inner ninja hitam", "co", "Nadia Putri", "Jl. Darmo Permai III No. 8, Surabaya", "transfer"],
  },
  {
    id: "ratna",
    name: "Bu Ratna",
    phone: "+62 815-5550-0381",
    lang: "id",
    start: 252,
    messages: ["Assalamualaikum kak, mau tanya bisa pesan seragam pengajian 40 pcs bordir nama?"],
    tags: ["custom"],
  },
  {
    id: "aisha",
    name: "Aisha R.",
    phone: "+62 811-5550-0452",
    lang: "en",
    start: 456,
    messages: ["Hi! do you ship to Batam?", "how much is the khimar wolfis in taupe?", "ok I'd like 1 please", "checkout", "Aisha Rahman", "Jl. Engku Putri No. 3, Batam Centre, Batam", "qris", "I have paid"],
    advance: 1,
  },
  {
    id: "salsa",
    name: "Salsa",
    phone: "+62 857-5550-0519",
    lang: "id",
    start: 545,
    messages: ["kak gamis linen senja ld nya berapa ya?", "mau gamis mocca L 1", "checkout", "Salsa Nabila", "Jl. Soekarno Hatta No. 9, Lowokwaru, Malang", "cod"],
    advance: 2,
  },
];

/** 21:00 WIB of the most recent night whose chats are all in the past. */
export function nightStart(now: number): number {
  const wib = new Date(now + 7 * 3600_000);
  let start = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate(), 21 - 7, 0);
  const last = Math.max(...SCRIPTS.map((script) => script.start + script.messages.length * 2)) * 60_000;
  while (start + last > now) start -= 24 * 3600_000;
  return start;
}

export type Seed = { world: World; convs: Conv[] };

let counter = 0;
export const newId = (prefix = "m") => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

export function seed(now: number): Seed {
  let world: World = { stock: openingStock(), orders: [], settings: { ...defaultSettings } };
  const base = nightStart(now);
  const convs: Conv[] = [];

  for (const script of SCRIPTS) {
    let conv: Conv = { id: script.id, name: script.name, phone: script.phone, live: false, lang: script.lang, cart: [], customer: {}, stage: "browse", handoff: false, unread: 0, messages: [], tags: script.tags ?? [] };
    let at = base + script.start * 60_000;
    for (const [index, text] of script.messages.entries()) {
      const typed = at + index * 75_000;
      const turn = quickTurn(text, conv, world, typed, script.lang);
      const ms = 1800 + ((index * 7 + script.start) % 5) * 400;
      const said: Msg = { id: `${script.id}-c${index}`, from: "customer", text, at: typed };
      const reply: Msg = { id: `${script.id}-b${index}`, from: "bot", text: turn.text, at: typed + ms, cards: turn.cards, buttons: turn.buttons, mode: "quick", ms };
      conv = { ...turn.conv, messages: [...conv.messages, said, reply] };
      world = turn.world;
    }
    at = base + (script.start + script.messages.length * 2) * 60_000;
    const order = world.orders.find((o) => o.convId === conv.id);
    if (order && script.advance) {
      // The owner handled it this morning at 08:10 and 08:40.
      const morning = nightStart(now) + 11 * 3600_000 + 10 * 60_000;
      for (let step = 0; step < script.advance; step++) {
        const when = Math.min(now - 60_000, morning + step * 30 * 60_000);
        const moved = advanceOrder(world, order.code, when);
        world = moved.world;
        if (moved.order) {
          const note = notifyStatus(moved.order, conv.lang, when);
          if (note) conv = { ...conv, messages: [...conv.messages, { ...note, id: `${script.id}-n${step}` }] };
        }
      }
    }
    if (conv.flag) conv.unread = 1;
    convs.push(conv);
  }
  return { world, convs: convs.reverse() };
}

/** Customer messages per hour over the last 24 hours, for the activity chart. */
export function hourlyActivity(convs: Conv[], now: number): { hour: number; count: number; after: boolean }[] {
  const end = now - (now % 3600_000) + 3600_000;
  const buckets = Array.from({ length: 24 }, (_, index) => {
    const startAt = end - (24 - index) * 3600_000;
    return { start: startAt, hour: new Date(startAt + 7 * 3600_000).getUTCHours(), count: 0, after: isAfterHours(startAt) };
  });
  // Chats from other customers that day, so the chart has the shape of a real shop.
  const background = [3, 2, 1, 1, 0, 1, 2, 4, 6, 7, 8, 9, 11, 9, 7, 6, 7, 9, 12, 14, 13, 10, 8, 5];
  for (const bucket of buckets) bucket.count += background[bucket.hour]!;
  for (const conv of convs) {
    for (const message of conv.messages) {
      if (message.from !== "customer") continue;
      const index = buckets.findIndex((bucket) => message.at >= bucket.start && message.at < bucket.start + 3600_000);
      if (index >= 0) buckets[index]!.count += 1;
    }
  }
  return buckets.map(({ hour, count, after }) => ({ hour, count, after }));
}

export const adminHours = `${String(store.adminHours.open).padStart(2, "0")}.00–${store.adminHours.close}.00`;
