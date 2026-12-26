"use client";

import { useEffect, useState } from "react";
import { findProduct } from "@/data/catalog";
import { cityLabel, paymentLabel, store } from "@/data/store";
import { rupiah, zoneById } from "@/lib/engine";
import type { Order, OrderStatus } from "@/lib/types";
import { IconBack, IconChat, IconCheck, IconMoon } from "../icons";
import { ProductPhoto } from "../Photo";
import { Stamp, wibStamp } from "./shared";
import type { ConsoleProps } from "./shared";

type Filter = "all" | OrderStatus;

export function Orders(props: ConsoleProps) {
  const { t, world, lang, order, onOrder } = props;
  const [filter, setFilter] = useState<Filter>("all");
  const counts: Record<Filter, number> = { all: world.orders.length, awaiting: 0, paid: 0, packed: 0, shipped: 0, cancelled: 0 };
  for (const o of world.orders) counts[o.status] += 1;
  const filters: Filter[] = ["all", "awaiting", "paid", "packed", "shipped", ...(counts.cancelled ? (["cancelled"] as const) : [])];
  // An order opened from elsewhere must stay visible, whatever the filter says.
  const picked = order ? world.orders.find((o) => o.code === order) : undefined;
  useEffect(() => {
    if (picked && filter !== "all" && picked.status !== filter) setFilter("all");
  }, [picked, filter]);
  const pick = (key: Filter) => {
    setFilter(key);
    if (picked && key !== "all" && picked.status !== key) onOrder(null);
  };
  const list = world.orders.filter((o) => filter === "all" || o.status === filter);
  const current = picked ?? list[0];

  return (
    <div className={`orders${order ? " is-open" : ""}`}>
      <div className="orders-list">
        <div className="chips" role="tablist" aria-label={t.navOrders}>
          {filters.map((key) => (
            <button type="button" key={key} role="tab" aria-selected={filter === key} className={filter === key ? "is-on" : ""} onClick={() => pick(key)}>
              {key === "all" ? t.filterAll : t.status[key]}
              <em>{counts[key]}</em>
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <p className="empty">{t.ordersEmpty}</p>
        ) : (
          <ul>
            {list.map((o) => (
              <li key={o.code}>
                <button type="button" className={`order-row${current?.code === o.code ? " is-on" : ""}`} aria-current={current?.code === o.code ? "true" : undefined} onClick={() => onOrder(o.code)}>
                  <span className="order-row-top">
                    <code>{o.code}</code>
                    <Stamp order={o} t={t} />
                  </span>
                  <span className="order-row-who">
                    {o.name} · {cityLabel(o.city)}
                  </span>
                  <span className="order-row-foot">
                    <b>{rupiah(o.total)}</b>
                    <time>
                      {o.afterHours ? <IconMoon size={10} /> : null}
                      {wibStamp(o.createdAt, lang)}
                    </time>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="orders-detail">{current ? <Detail {...props} order={current} key={current.code} /> : <p className="empty">{t.orderPick}</p>}</div>
    </div>
  );
}

function Barcode({ value }: { value: string }) {
  const bars: { x: number; w: number }[] = [];
  let x = 0;
  for (const char of `*${value}*`) {
    const n = char.charCodeAt(0);
    for (let bit = 0; bit < 5; bit++) {
      const w = ((n >> bit) & 1) + 1;
      if (bit % 2 === 0) bars.push({ x, w });
      x += w + (bit % 2 === 0 ? 0 : 0.4);
    }
    x += 1.6;
  }
  return (
    <svg className="barcode" viewBox={`0 0 ${x} 20`} preserveAspectRatio="none" role="img" aria-label={value}>
      {bars.map((bar, index) => (
        <rect key={index} x={bar.x} y="0" width={bar.w} height="20" />
      ))}
    </svg>
  );
}

function Detail({ order, t, lang, convs, spot, onOrder, onAdvance, onMarkPaid, onRemind, onCancel, onSelect, setTab }: Omit<ConsoleProps, "order"> & { order: Order }) {
  const [confirming, setConfirming] = useState(false);
  const conv = convs.find((c) => c.id === order.convId);
  const zone = zoneById(order.zone);
  const steps: { key: keyof typeof t.timelineSteps; at?: number }[] =
    order.status === "cancelled"
      ? [{ key: "created", at: order.createdAt }, ...(order.remindedAt ? [{ key: "reminded" as const, at: order.remindedAt }] : []), { key: "cancelled", at: order.cancelledAt }]
      : [
          { key: "created", at: order.createdAt },
          ...(order.remindedAt && !order.paidAt ? [{ key: "reminded" as const, at: order.remindedAt }] : []),
          { key: "paid", at: order.paidAt },
          { key: "packed", at: order.packedAt },
          { key: "shipped", at: order.shippedAt },
        ];
  const next = order.status === "paid" || order.status === "packed" ? order.status : undefined;
  return (
    <article className="od">
      <header className="od-head">
        <button type="button" className="od-back" aria-label={t.back} onClick={() => onOrder(null)}>
          <IconBack size={18} />
        </button>
        <code>{order.code}</code>
        <Stamp order={order} t={t} />
        {conv && (
          <button
            type="button"
            className="btn btn-quiet od-chat"
            onClick={() => {
              onSelect(conv.id);
              setTab("inbox");
            }}
          >
            <IconChat size={14} /> {t.openChat}
          </button>
        )}
      </header>

      <div className="od-actions">
        {next && (
          <button type="button" className="btn btn-ink" data-spot={spot === `advance:${order.code}` ? "true" : undefined} onClick={() => onAdvance(order.code)}>
            {t.advance[next]}
          </button>
        )}
        {order.status === "awaiting" &&
          (confirming ? (
            <span className="od-confirm">
              {t.cancelConfirm}
              <button type="button" className="btn btn-danger" onClick={() => onCancel(order.code)}>
                {t.cancelYes}
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => setConfirming(false)}>
                {t.cancelNo}
              </button>
            </span>
          ) : (
            <>
              <button type="button" className="btn btn-ink" disabled={Boolean(order.remindedAt)} onClick={() => onRemind(order.code)}>
                {order.remindedAt ? t.reminded : t.remind}
              </button>
              <button type="button" className="btn btn-line" onClick={() => onMarkPaid(order.code)}>
                {t.markPaid}
              </button>
              <button type="button" className="btn btn-quiet is-danger" onClick={() => setConfirming(true)}>
                {t.cancel}
              </button>
            </>
          ))}
        <p className="od-note">{order.status === "awaiting" ? t.awaitingNote : order.status === "shipped" ? t.shippedNote : order.status === "cancelled" ? t.cancelledNote : null}</p>
      </div>

      <ol className="od-steps" aria-label={t.timeline}>
        {steps.map((step) => (
          <li key={step.key} className={step.at ? (step.key === "cancelled" ? "is-off" : "is-done") : ""}>
            <span className="dot">{step.at ? <IconCheck size={10} /> : null}</span>
            <b>{t.timelineSteps[step.key]}</b>
            <time>{step.at ? wibStamp(step.at, lang) : ""}</time>
          </li>
        ))}
      </ol>

      <div className="od-grid">
        <section>
          <h4>{t.customer}</h4>
          <p>
            <b>{order.name}</b>
            <br />
            <span className="mono">{conv?.phone ?? ""}</span>
          </p>
          <h4>{t.address}</h4>
          <p>
            {order.address}
            <br />
            <span className="muted">
              {cityLabel(order.city)}
              {zone ? ` · ${zone.label[lang]}` : ""}
            </span>
          </p>
          {order.afterHours && (
            <p className="od-night">
              <IconMoon size={12} /> {t.afterHours}
            </p>
          )}
        </section>
        <section>
          <h4>{t.items}</h4>
          <ul className="od-lines">
            {order.lines.map((line) => {
              const product = findProduct(line.product)!;
              const variant = product.variants.find((v) => v.name === line.variant);
              return (
                <li key={`${line.product}-${line.variant}`}>
                  <ProductPhoto product={product} variant={variant} />
                  <span>
                    {product.short}
                    <small>
                      {line.variant} · {line.qty} × {rupiah(line.price)}
                    </small>
                  </span>
                  <b>{rupiah(line.price * line.qty)}</b>
                </li>
              );
            })}
          </ul>
          <dl className="od-sum">
            <div>
              <dt>{t.subtotal}</dt>
              <dd>{rupiah(order.quote.subtotal)}</dd>
            </div>
            {order.quote.discount > 0 && (
              <div>
                <dt>{t.discount}</dt>
                <dd>−{rupiah(order.quote.discount)}</dd>
              </div>
            )}
            <div>
              <dt>
                {t.shipping} · {order.quote.weightKg} kg
              </dt>
              <dd>{order.quote.shipping ? rupiah(order.quote.shipping) : t.free}</dd>
            </div>
            {order.uniqueCode > 0 && (
              <div>
                <dt>{t.uniqueCode}</dt>
                <dd>{rupiah(order.uniqueCode)}</dd>
              </div>
            )}
            <div className="is-total">
              <dt>
                {t.total} · {paymentLabel[order.payment][lang]}
              </dt>
              <dd>{rupiah(order.total)}</dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="od-label-wrap">
        <h4>{t.label}</h4>
        {order.status === "packed" || order.status === "shipped" ? (
          <div className="label">
            <div className="label-top">
              <b>RINAI HIJAB</b>
              <span>
                {t.labelCourier} · {order.quote.weightKg} kg
              </span>
            </div>
            <div className="label-body">
              <div>
                <small>{t.labelTo}</small>
                <b>{order.name}</b>
                <span>{order.address}</span>
              </div>
              <div>
                <small>{t.labelFrom}</small>
                <span>
                  {store.name}, {store.city}
                </span>
                <small>{order.code}</small>
              </div>
            </div>
            <div className="label-code">
              <Barcode value={order.resi ?? order.code} />
              <code>{order.resi ?? order.code}</code>
            </div>
          </div>
        ) : (
          <p className="muted">{t.labelPending}</p>
        )}
      </section>
    </article>
  );
}
