import type { Settings } from "@/data/store";
import type { Copy } from "@/lib/i18n";
import type { Conv, Lang, LogEntry, Order, World } from "@/lib/types";

export type ConsoleTab = "home" | "inbox" | "orders" | "stock" | "rules";
export type Brain = "unknown" | "ai" | "quick";

export type ConsoleProps = {
  t: Copy;
  lang: Lang;
  convs: Conv[];
  world: World;
  log: LogEntry[];
  brain: Brain;
  now: number;
  tab: ConsoleTab;
  setTab: (tab: ConsoleTab) => void;
  /** The conversation shown in the inbox, and whether its thread is open on a narrow screen. */
  selected: string;
  threadOpen: boolean;
  onSelect: (id: string) => void;
  onThreadClose: () => void;
  /** The order whose detail is open. */
  order: string | null;
  onOrder: (code: string | null) => void;
  /** A control the guided demo is about to press, e.g. `advance:RH-AB12`. */
  spot: string | null;
  onAdvance: (code: string) => void;
  onMarkPaid: (code: string) => void;
  onRemind: (code: string) => void;
  onCancel: (code: string) => void;
  onSetting: (key: keyof Settings, value: boolean) => void;
  onStock: (product: string, variant: string, delta: number) => void;
  onTakeOver: (id: string, on: boolean) => void;
  onAdminReply: (id: string, text: string) => void;
  onResolve: (id: string) => void;
  /** Sends a customer message into the phone, to test an answer. */
  onAsk: (text: string) => void;
};

/** Reasons the assistant gives when it passes a chat on. They are stored in Indonesian. */
const REASONS_EN: Record<string, string> = {
  "Komplain pelanggan": "Customer complaint",
  "Pesanan custom / seragam": "Custom or uniform order",
  "Minta bicara dengan admin": "Asked for the admin",
  "Minta admin": "Asked for the admin",
};

export function reason(text: string, lang: Lang): string {
  return lang === "en" ? (REASONS_EN[text] ?? text) : text;
}

export function Stamp({ order, t }: { order: Order; t: Copy }) {
  const label = order.payment === "cod" && order.status === "paid" ? t.statusCod : t.status[order.status];
  return <span className={`stamp-s is-${order.status}`}>{label}</span>;
}

export function isNight(at: number): boolean {
  const hour = new Date(at + 7 * 3600_000).getUTCHours();
  return hour < 8 || hour >= 21;
}

/** Day and time in WIB, short: "Sel 23.41" or "Tue 23:41". */
export function wibStamp(at: number, lang: Lang): string {
  const date = new Date(at + 7 * 3600_000);
  const days = lang === "id" ? ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  return `${days[date.getUTCDay()]} ${hh}${lang === "id" ? "." : ":"}${mm}`;
}

export function lowStockCount(world: World, variants: { product: string; name: string }[]): number {
  return variants.filter((v) => (world.stock[v.product]?.[v.name] ?? 0) <= 3).length;
}
