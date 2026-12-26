"use client";

import { useState } from "react";
import { products } from "@/data/catalog";
import { rupiah } from "@/lib/engine";
import { ProductPhoto, Swatch } from "../Photo";
import type { ConsoleProps } from "./shared";

type Filter = "all" | "low" | "out";

export function Stock({ t, lang, world, onStock, onAsk }: ConsoleProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const level = (product: string, variant: string) => world.stock[product]?.[variant] ?? 0;
  const match = (n: number) => filter === "all" || (filter === "out" ? n <= 0 : n > 0 && n <= 3);
  const all = products.flatMap((product) => product.variants.map((v) => level(product.id, v.name)));
  const counts: Record<Filter, number> = { all: all.length, low: all.filter((n) => n > 0 && n <= 3).length, out: all.filter((n) => n <= 0).length };
  const labels: Record<Filter, string> = { all: t.stockAll, low: t.stockLow, out: t.stockOut };
  const shown = products.map((product) => ({ product, variants: product.variants.filter((v) => match(level(product.id, v.name))) })).filter((group) => group.variants.length);
  return (
    <div className="stock">
      <p className="hint">{t.stockHint}</p>
      <div className="chips" role="tablist" aria-label={t.navStock}>
        {(["all", "low", "out"] as const).map((key) => (
          <button type="button" key={key} role="tab" aria-selected={filter === key} className={filter === key ? "is-on" : ""} onClick={() => setFilter(key)}>
            {labels[key]}
            <em>{counts[key]}</em>
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="empty">{t.stockEmpty}</p>}
      {shown.map(({ product, variants }) => (
        <section className="stock-product" key={product.id}>
          <header>
            <ProductPhoto product={product} variant={product.variants[0]} />
            <div>
              <b>{product.name}</b>
              <small>{rupiah(product.price)}</small>
            </div>
            <button type="button" className="btn btn-quiet" onClick={() => onAsk(lang === "id" ? `${product.short} ready warna apa saja?` : `Which colours of the ${product.short} are in stock?`)}>
              {t.askInChat}
            </button>
            <button type="button" className="btn btn-line" onClick={() => product.variants.forEach((v) => onStock(product.id, v.name, 10))}>
              {t.restock}
            </button>
          </header>
          <ul>
            {variants.map((variant) => {
              const n = level(product.id, variant.name);
              return (
                <li key={variant.name} className={n <= 0 ? "is-out" : n <= 3 ? "is-low" : ""}>
                  <Swatch product={product} variant={variant} size={14} />
                  <span className="stock-v">{variant.name}</span>
                  {n <= 3 && <em>{n <= 0 ? t.stockOut : t.stockLow}</em>}
                  <span className="stepper">
                    <button type="button" aria-label={`${variant.name} −1`} onClick={() => onStock(product.id, variant.name, -1)} disabled={n <= 0}>
                      −
                    </button>
                    <output>{n}</output>
                    <button type="button" aria-label={`${variant.name} +1`} onClick={() => onStock(product.id, variant.name, 1)}>
                      +
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
