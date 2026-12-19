"use client";

import { useState } from "react";
import { findProduct } from "@/data/catalog";
import { cityLabel, paymentLabel, zones } from "@/data/store";
import { rupiah } from "@/lib/engine";
import type { Copy } from "@/lib/i18n";
import type { Card, Lang, Order, World } from "@/lib/types";
import { ProductArt, Swatch } from "./Art";
import { IconAlert, IconCheck, IconCopy, IconTruck } from "./icons";

type Ctx = { world: World; lang: Lang; t: Copy; onSend: (text: string) => void; disabled?: boolean };

export function ChatCard({ card, ...ctx }: Ctx & { card: Card }) {
  switch (card.type) {
    case "catalog":
      return <Catalog ids={card.ids} {...ctx} />;
    case "product":
      return <ProductCard id={card.id} stock={card.stock} focus={card.focus} {...ctx} />;
    case "colour":
      return <ColourCard colour={card.colour} matches={card.matches} {...ctx} />;
    case "cart":
      return <CartCard card={card} {...ctx} />;
    case "shipping":
      return <ShippingCard card={card} {...ctx} />;
    case "invoice": {
      const order = ctx.world.orders.find((o) => o.code === card.code);
      return order ? <Invoice order={order} {...ctx} /> : null;
    }
    case "status": {
      const order = ctx.world.orders.find((o) => o.code === card.code);
      return order ? <StatusCard order={order} status={card.status ?? order.status} {...ctx} /> : null;
    }
    case "handoff":
      return (
        <div className="wc wc-handoff">
          <IconAlert size={18} />
          <div>
            <b>{ctx.t.handoffCard}</b>
            <p>{ctx.t.handoffCardText}</p>
          </div>
        </div>
      );
  }
}

function Catalog({ ids, t, lang, onSend, disabled, world }: Ctx & { ids: string[] }) {
  return (
    <div className="wc-rail" role="list">
      {ids.map((id) => {
        const product = findProduct(id);
        if (!product) return null;
        const ready = product.variants.filter((v) => (world.stock[id]?.[v.name] ?? 0) > 0);
        return (
          <div className="wc wc-mini" key={id} role="listitem">
            <ProductArt product={product} size={96} className="wc-mini-art" />
            <b>{product.short}</b>
            <span className="wc-price">{rupiah(product.price)}</span>
            <span className="wc-dots" aria-label={`${ready.length} ${t.colourIn}`}>
              {product.variants.slice(0, 6).map((v) => (
                <Swatch key={v.name} variant={v} size={10} />
              ))}
            </span>
            <button type="button" className="wc-btn" disabled={disabled} onClick={() => onSend(lang === "id" ? `${product.short} ready warna apa aja?` : `Which colours of the ${product.short} are in stock?`)}>
              {t.ask}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function ProductCard({ id, stock, focus, t, lang, onSend, disabled }: Ctx & { id: string; stock: Record<string, number>; focus?: string }) {
  const product = findProduct(id);
  const [picked, setPicked] = useState(focus ?? product?.variants.find((v) => (stock[v.name] ?? 0) > 0)?.name ?? product?.variants[0]?.name);
  if (!product) return null;
  const variant = product.variants.find((v) => v.name === picked) ?? product.variants[0]!;
  const left = stock[variant.name] ?? 0;
  return (
    <div className="wc wc-product">
      <ProductArt product={product} variant={variant} size={220} className="wc-art" />
      <div className="wc-body">
        <b className="wc-title">{product.name}</b>
        <span className="wc-price">{rupiah(product.price)}</span>
        <span className="wc-specs">{product.specs[lang]}</span>
        <div className="wc-variants" role="radiogroup" aria-label={t.colourIn}>
          {product.variants.map((v) => {
            const n = stock[v.name] ?? 0;
            return (
              <button type="button" key={v.name} role="radio" aria-checked={v.name === variant.name} className={`wc-chip${v.name === variant.name ? " is-on" : ""}${n <= 0 ? " is-out" : ""}`} onClick={() => setPicked(v.name)}>
                <Swatch variant={v} size={12} />
                {v.name}
                <em>{n <= 0 ? t.soldOut : n}</em>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="wc-btn wc-btn-solid"
          disabled={disabled || left <= 0}
          onClick={() => onSend(lang === "id" ? `Mau 1 ${product.short} ${variant.name.replace(" · ", " ")}` : `I'd like 1 ${product.short} ${variant.name.replace(" · ", " ")}`)}
        >
          {left <= 0 ? t.soldOut : `${t.addToCart} ${variant.name}`}
        </button>
      </div>
    </div>
  );
}

function ColourCard({ colour, matches, t, lang, onSend, disabled }: Ctx & { colour: string; matches: { product: string; variant: string; stock: number }[] }) {
  return (
    <div className="wc wc-list">
      <div className="wc-head">
        {t.colourIn} {colour}
      </div>
      {matches.map((match) => {
        const product = findProduct(match.product)!;
        const variant = product.variants.find((v) => v.name === match.variant)!;
        return (
          <button
            type="button"
            className="wc-row"
            key={`${match.product}-${match.variant}`}
            disabled={disabled || match.stock <= 0}
            onClick={() => onSend(lang === "id" ? `Mau 1 ${product.short} ${variant.name.replace(" · ", " ")}` : `I'd like 1 ${product.short} ${variant.name.replace(" · ", " ")}`)}
          >
            <ProductArt product={product} variant={variant} size={40} />
            <span className="wc-row-main">
              <b>{product.name}</b>
              <small>
                {variant.name} · {rupiah(product.price)}
              </small>
            </span>
            <span className={`wc-stock${match.stock <= 0 ? " is-out" : match.stock <= 3 ? " is-low" : ""}`}>{match.stock <= 0 ? t.soldOut : `${match.stock} ${t.pcs}`}</span>
          </button>
        );
      })}
    </div>
  );
}

function CartCard({ card, t }: Ctx & { card: Extract<Card, { type: "cart" }> }) {
  const q = card.quote;
  return (
    <div className="wc wc-receipt">
      <div className="wc-head">🛒 {t.cart}</div>
      {card.lines.map((line) => {
        const product = findProduct(line.product)!;
        const variant = product.variants.find((v) => v.name === line.variant);
        return (
          <div className="wc-line" key={`${line.product}-${line.variant}`}>
            {variant && <Swatch variant={variant} size={10} />}
            <span>
              {line.qty}× {product.short} <small>{line.variant}</small>
            </span>
            <b>{rupiah(line.price * line.qty)}</b>
          </div>
        );
      })}
      <div className="wc-sum">
        <span>{t.subtotal}</span>
        <span>{rupiah(q.subtotal)}</span>
      </div>
      {q.discount > 0 && (
        <div className="wc-sum is-good">
          <span>{t.discount}</span>
          <span>−{rupiah(q.discount)}</span>
        </div>
      )}
      {card.city && (
        <div className="wc-sum">
          <span>
            {t.shipping} {cityLabel(card.city)} · {q.weightKg} kg
          </span>
          <span>{q.shipping ? rupiah(q.shipping) : <b className="is-good">{t.free}</b>}</span>
        </div>
      )}
      <div className="wc-sum wc-total">
        <span>{t.total}</span>
        <span>{rupiah(card.city ? q.total : q.subtotal - q.discount)}</span>
      </div>
    </div>
  );
}

function ShippingCard({ card, t, lang }: Ctx & { card: Extract<Card, { type: "shipping" }> }) {
  const zone = zones.find((z) => z.id === card.zone)!;
  const eta = card.days[0] === card.days[1] ? `${card.days[0]}` : `${card.days[0]}–${card.days[1]}`;
  return (
    <div className="wc wc-ship">
      <IconTruck size={22} />
      <div>
        <small>
          Malang → {cityLabel(card.city)} · {zone.label[lang]}
        </small>
        <b>{card.free ? t.free : `${rupiah(card.perKg)}${t.perKg}`}</b>
        <small>
          {eta} {t.days}
        </small>
      </div>
    </div>
  );
}

/** A grid that looks like a QR code but encodes nothing, so it can never be paid. */
function FakeQr({ seed }: { seed: string }) {
  const size = 25;
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const cells: [number, number][] = [];
  const inFinder = (x: number, y: number) => (x < 8 && y < 8) || (x > size - 9 && y < 8) || (x < 8 && y > size - 9);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      h = Math.imul(h ^ (x * 31 + y * 17), 2654435761);
      if (!inFinder(x, y) && (h >>> 28) % 2 === 0) cells.push([x, y]);
    }
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" fill="#111" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" />
      <rect x={x + 2} y={y + 2} width="3" height="3" fill="#111" />
    </g>
  );
  return (
    <svg viewBox={`-1 -1 ${size + 2} ${size + 2}`} className="qr" role="img" aria-label="QRIS demo">
      <rect x="-1" y="-1" width={size + 2} height={size + 2} fill="#fff" />
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#111" />
      ))}
      {finder(0, 0)}
      {finder(size - 7, 0)}
      {finder(0, size - 7)}
      <rect x="7.5" y="10.5" width="10" height="4" rx="1" fill="#fff" />
      <text x="12.5" y="13.6" textAnchor="middle" fontSize="2.6" fontWeight="800" fill="#c0392b" fontFamily="system-ui, sans-serif">
        DEMO
      </text>
    </svg>
  );
}

function Invoice({ order, t, lang }: Ctx & { order: Order }) {
  const [copied, setCopied] = useState(false);
  const paid = order.status !== "awaiting";
  const va = `8808 0000 ${order.code.slice(3)}`;
  return (
    <div className={`wc wc-invoice${paid ? " is-paid" : ""}`}>
      <div className="wc-inv-head">
        <span>{t.invoice}</span>
        <b>{order.code}</b>
      </div>
      <div className="wc-inv-total">
        <small>{t.total}</small>
        <strong>{rupiah(order.total)}</strong>
        {order.quote.shipping === 0 && <em className="is-good">{t.shipping}: {t.free}</em>}
      </div>
      {order.payment === "qris" && !paid && (
        <div className="wc-qr">
          <FakeQr seed={order.code} />
          <small>{t.scan}</small>
          <small className="wc-demo">{t.qrisDemo}</small>
        </div>
      )}
      {order.payment === "transfer" && !paid && (
        <div className="wc-va">
          <small>{t.vaDemo}</small>
          <div>
            <code>{va}</code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(va.replace(/\s/g, "")).then(() => setCopied(true));
                window.setTimeout(() => setCopied(false), 1600);
              }}
            >
              <IconCopy size={14} /> {copied ? t.copied : t.copy}
            </button>
          </div>
          <small>{t.transferExact}</small>
        </div>
      )}
      {order.payment === "cod" && <p className="wc-note">{t.codNote}</p>}
      <div className="wc-inv-foot">
        <span>
          {t.payBy} {paymentLabel[order.payment][lang]}
        </span>
        {paid && (
          <span className="wc-paid">
            <IconCheck size={14} /> {t.status.paid}
          </span>
        )}
      </div>
    </div>
  );
}

function StatusCard({ order, status, t }: Ctx & { order: Order; status: Order["status"] }) {
  // The card shows the status at the time of the message, like a real chat log.
  const reached = { awaiting: 0, paid: 1, packed: 2, shipped: 3 }[status];
  return (
    <div className="wc wc-status">
      <div className="wc-head">
        {t.orderStatus} · <b>{order.code}</b>
      </div>
      <ol className="steps">
        {t.statusSteps.map((label, index) => (
          <li key={label} className={index <= reached ? "is-done" : ""}>
            <span className="dot">{index <= reached ? <IconCheck size={11} /> : null}</span>
            {label}
          </li>
        ))}
      </ol>
      {order.resi && status === "shipped" && (
        <p className="wc-note">
          Resi <code>{order.resi}</code>
        </p>
      )}
    </div>
  );
}
