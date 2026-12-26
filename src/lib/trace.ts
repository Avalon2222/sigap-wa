import { findProduct } from "../data/catalog.ts";
import { cityLabel } from "../data/store.ts";
import { zoneById } from "./engine.ts";
import type { Lang, Result, Trace } from "./types.ts";

/**
 * Turns what the shop engine answered into short, readable steps. The dashboard
 * shows them under a reply so the owner can see why the assistant said what it said.
 */

export type TraceStep = { tone: "ok" | "stop" | "info"; label: string; text: string };

type L = (id: string, en: string) => string;

function item(product?: string, variant?: string): string {
  const found = product ? findProduct(product) : undefined;
  return `${found?.short ?? product ?? ""}${variant ? ` ${variant}` : ""}`.trim();
}

function step(result: Result, t: L): TraceStep | undefined {
  switch (result.kind) {
    case "show":
      if (result.product) {
        const stock = result.left === undefined ? "" : result.left > 0 ? t(`: sisa ${result.left} pcs`, `: ${result.left} left`) : t(": habis", ": sold out");
        return { tone: "ok", label: t("Baca stok", "Read stock"), text: `${item(result.product, result.variant)}${stock}` };
      }
      if (result.variant) return { tone: result.ok ? "ok" : "stop", label: t("Cari warna", "Find colour"), text: result.ok ? result.variant : t(`${result.variant} tidak ada di katalog`, `${result.variant} is not in the catalog`) };
      return { tone: "ok", label: t("Buka katalog", "Open catalog"), text: t("Semua produk dengan stok terbaru", "Every product with current stock") };
    case "add":
      if (result.ok) return { tone: "ok", label: t("Isi keranjang", "Add to cart"), text: `+${result.qty} ${item(result.product, result.variant)}` };
      return {
        tone: "stop",
        label: t("Keranjang ditahan", "Cart held"),
        text: {
          unknown_product: t("produk tidak ada di katalog", "product is not in the catalog"),
          need_variant: t(`${item(result.product)}: warna belum dipilih`, `${item(result.product)}: no colour chosen yet`),
          unknown_variant: t(`${item(result.product)}: warna tidak dikenal`, `${item(result.product)}: unknown colour`),
          sold_out: t(`${item(result.product, result.variant)} habis`, `${item(result.product, result.variant)} is sold out`),
          short: t(`${item(result.product, result.variant)} tinggal ${result.left} pcs`, `only ${result.left} of ${item(result.product, result.variant)} left`),
          bad_qty: t("jumlah tidak jelas", "quantity is unclear"),
        }[result.problem],
      };
    case "remove":
      return { tone: result.ok ? "ok" : "stop", label: t("Ubah keranjang", "Change cart"), text: result.ok ? t(`${item(result.product, result.variant)} dihapus`, `${item(result.product, result.variant)} removed`) : t("produk tidak ada di keranjang", "item is not in the cart") };
    case "clear":
      return { tone: "ok", label: t("Ubah keranjang", "Change cart"), text: t("keranjang dikosongkan", "cart emptied") };
    case "customer": {
      if (result.cityUnknown) return { tone: "stop", label: t("Data pelanggan", "Customer details"), text: t(`kota ${result.cityUnknown} tidak ada di daftar kirim`, `${result.cityUnknown} is not on the shipping list`) };
      if (!result.changed.length) return undefined;
      const names = { name: t("nama", "name"), city: t("kota", "city"), address: t("alamat", "address") };
      return { tone: "ok", label: t("Simpan data pelanggan", "Save customer details"), text: [...new Set(result.changed)].map((key) => names[key]).join(", ") };
    }
    case "shipping": {
      if (!result.ok) return { tone: "stop", label: t("Hitung ongkir", "Work out shipping"), text: t("kota tidak dikenal", "unknown city") };
      const zone = zoneById(result.zone);
      return { tone: "ok", label: t("Hitung ongkir", "Work out shipping"), text: `${cityLabel(result.city)}${zone ? ` · ${t(zone.label.id, zone.label.en)}` : ""}` };
    }
    case "checkout":
      if (result.ok) return { tone: "ok", label: t("Buat pesanan", "Create order"), text: t(`${result.code} dibuat, stok dikurangi`, `${result.code} created, stock reserved`) };
      return {
        tone: "stop",
        label: t("Checkout ditahan", "Checkout held"),
        text: {
          empty: t("keranjang kosong", "the cart is empty"),
          need_name: t("nama penerima belum ada", "recipient name is missing"),
          need_city: t("kota belum ada", "city is missing"),
          need_address: t("alamat belum ada", "address is missing"),
          need_payment: t("cara bayar belum dipilih", "no payment method chosen"),
          cod_area: t("COD hanya untuk Malang Raya", "COD is for Greater Malang only"),
          cod_off: t("COD sedang dimatikan pemilik", "COD is switched off by the owner"),
          stock: t("stok berubah sejak masuk keranjang", "stock changed since it was added"),
        }[result.problem],
      };
    case "track":
      return { tone: result.ok ? "ok" : "stop", label: t("Lacak pesanan", "Track order"), text: result.ok ? `${result.code}` : t("pesanan tidak ditemukan", "order not found") };
    case "paid":
      if (result.waiting) return { tone: "stop", label: t("Cek pembayaran", "Check payment"), text: t(`${result.code}: belum ada dana masuk`, `${result.code}: no money received yet`) };
      if (result.ok) return { tone: "ok", label: t("Cek pembayaran", "Check payment"), text: t(`${result.code}: sudah lunas`, `${result.code}: already paid`) };
      return { tone: "stop", label: t("Cek pembayaran", "Check payment"), text: t("tidak ada tagihan terbuka", "no open invoice") };
    case "handoff":
      return { tone: "stop", label: t("Teruskan ke admin", "Pass to the admin"), text: result.reason };
  }
}

export function traceSteps(trace: Trace | undefined, lang: Lang): TraceStep[] {
  const t: L = (id, en) => (lang === "id" ? id : en);
  const steps = (trace?.results ?? []).map((result) => step(result, t)).filter((entry): entry is TraceStep => Boolean(entry));
  if (!steps.length) return [{ tone: "info", label: t("Info toko", "Shop info"), text: t("dijawab dari data toko, tidak ada yang diubah", "answered from shop data, nothing was changed") }];
  return steps;
}
