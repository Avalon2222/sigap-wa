import { openingStock } from "../src/data/catalog.ts";
import { defaultSettings } from "../src/data/store.ts";
import { quickTurn } from "../src/lib/quick.ts";
import type { Turn } from "../src/lib/quick.ts";
import type { Conv, Lang, World } from "../src/lib/types.ts";

/** 10:00 WIB on a Tuesday (inside admin hours, before the shipping cut-off). */
export const DAYTIME = Date.UTC(2026, 11, 15, 3, 0);
/** 23:30 WIB on the same Tuesday. */
export const NIGHT = Date.UTC(2026, 11, 15, 16, 30);

export function freshConv(lang: Lang = "id"): Conv {
  return { id: "live", name: "Kamu", phone: "+62 812-0000-0000", live: true, lang, cart: [], customer: {}, stage: "browse", handoff: false, unread: 0, messages: [], tags: [] };
}

export function freshWorld(): World {
  return { stock: openingStock(), orders: [], settings: { ...defaultSettings } };
}

/** Plays customer messages through the quick mode and returns every turn. */
export function chat(messages: string[], now = DAYTIME, start?: { conv?: Conv; world?: World }): { turns: Turn[]; conv: Conv; world: World } {
  let conv = start?.conv ?? freshConv();
  let world = start?.world ?? freshWorld();
  const turns: Turn[] = [];
  for (const [index, text] of messages.entries()) {
    const turn = quickTurn(text, conv, world, now + index * 60_000, "id");
    turns.push(turn);
    conv = turn.conv;
    world = turn.world;
  }
  return { turns, conv, world };
}
