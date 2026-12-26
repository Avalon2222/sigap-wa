"use client";

import { useMemo, useState } from "react";
import { products } from "@/data/catalog";
import { rupiah, wibClock } from "@/lib/engine";
import { hourlyActivity } from "@/lib/seed";
import type { LogEntry } from "@/lib/types";
import { IconAlert, IconBell, IconBox, IconLayers, IconTruck } from "../icons";
import { reason } from "./shared";
import type { ConsoleProps } from "./shared";

export function Home(props: ConsoleProps) {
  return (
    <div className="home">
      <Todo {...props} />
      <Kpis {...props} />
      <div className="home-split">
        <Activity {...props} />
        <Feed {...props} />
      </div>
    </div>
  );
}

/* ---------- what needs the owner ---------- */

function Todo({ t, convs, world, spot, setTab, onSelect, onOrder, onAdvance, onRemind }: ConsoleProps) {
  const flagged = convs.filter((conv) => conv.flag);
  const toPack = world.orders.filter((order) => order.status === "paid");
  const toShip = world.orders.filter((order) => order.status === "packed");
  const unpaid = world.orders.filter((order) => order.status === "awaiting");
  const low = products.reduce((sum, product) => sum + product.variants.filter((v) => (world.stock[product.id]?.[v.name] ?? 0) <= 3).length, 0);
  const empty = !flagged.length && !toPack.length && !toShip.length && !unpaid.length && !low;
  const openOrder = (code: string) => {
    onOrder(code);
    setTab("orders");
  };
  return (
    <section className="todo" aria-label={t.todoTitle}>
      <h3>
        {t.todoTitle}
        <em>{flagged.length + toPack.length + toShip.length + unpaid.length}</em>
      </h3>
      {empty ? (
        <p className="todo-empty">{t.todoEmpty}</p>
      ) : (
        <ul>
          {flagged.map((conv) => (
            <li key={conv.id} className="is-warn">
              <IconAlert size={16} />
              <span>
                <b>{conv.live ? t.you : conv.name}</b> {t.todoChat}
              </span>
              <button
                type="button"
                onClick={() => {
                  onSelect(conv.id);
                  setTab("inbox");
                }}
              >
                {t.todoChatAction}
              </button>
            </li>
          ))}
          {toPack.map((order) => (
            <li key={order.code}>
              <IconBox size={16} />
              <span>
                <button type="button" className="code" onClick={() => openOrder(order.code)}>
                  {order.code}
                </button>{" "}
                {t.todoPack}
              </span>
              <button type="button" data-spot={spot === `advance:${order.code}` ? "true" : undefined} onClick={() => onAdvance(order.code)}>
                {t.todoPackAction}
              </button>
            </li>
          ))}
          {toShip.map((order) => (
            <li key={order.code}>
              <IconTruck size={16} />
              <span>
                <button type="button" className="code" onClick={() => openOrder(order.code)}>
                  {order.code}
                </button>{" "}
                {t.todoShip}
              </span>
              <button type="button" data-spot={spot === `advance:${order.code}` ? "true" : undefined} onClick={() => onAdvance(order.code)}>
                {t.todoShipAction}
              </button>
            </li>
          ))}
          {unpaid.map((order) => (
            <li key={order.code}>
              <IconBell size={16} />
              <span>
                <button type="button" className="code" onClick={() => openOrder(order.code)}>
                  {order.code}
                </button>{" "}
                {t.todoUnpaid} · {rupiah(order.total)}
              </span>
              <button type="button" disabled={Boolean(order.remindedAt)} onClick={() => onRemind(order.code)}>
                {order.remindedAt ? t.reminded : t.todoUnpaidAction}
              </button>
            </li>
          ))}
          {low > 0 && (
            <li className="is-soft">
              <IconLayers size={16} />
              <span>
                <b>{low}</b> {t.todoStock}
              </span>
              <button type="button" onClick={() => setTab("stock")}>
                {t.todoStockAction}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

/* ---------- numbers ---------- */

function Kpis({ t, convs, world, now, lang }: ConsoleProps) {
  const activity = useMemo(() => hourlyActivity(convs, now), [convs, now]);
  const chats = activity.reduce((sum, bucket) => sum + bucket.count, 0);
  const times = convs.flatMap((conv) => conv.messages.filter((m) => m.from === "bot" && m.ms).map((m) => m.ms!));
  const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length / 1000 : 0;
  const settled = world.orders.filter((order) => order.status !== "awaiting" && order.status !== "cancelled");
  const revenue = settled.reduce((sum, order) => sum + order.total, 0);
  const counted = world.orders.filter((order) => order.status !== "cancelled");
  const night = counted.length ? Math.round((counted.filter((order) => order.afterHours).length / counted.length) * 100) : 0;
  const fmt = (value: number) => value.toLocaleString(lang === "id" ? "id-ID" : "en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <dl className="kpis">
      <div>
        <dt>{t.kpiChats}</dt>
        <dd>{chats}</dd>
        <small>{t.kpiChatsSub}</small>
      </div>
      <div>
        <dt>{t.kpiSpeed}</dt>
        <dd>
          {fmt(avg)}
          <i>{t.kpiSpeedUnit}</i>
        </dd>
        <small>{t.kpiSpeedSub}</small>
      </div>
      <div>
        <dt>{t.kpiRevenue}</dt>
        <dd>{rupiah(revenue)}</dd>
        <small>
          {settled.length} {t.kpiRevenueSub}
        </small>
      </div>
      <div>
        <dt>{t.kpiNight}</dt>
        <dd>
          {night}
          <i>%</i>
        </dd>
        <small>{t.kpiNightSub}</small>
      </div>
    </dl>
  );
}

function Activity({ t, convs, now }: ConsoleProps) {
  const data = useMemo(() => hourlyActivity(convs, now), [convs, now]);
  const max = Math.max(...data.map((d) => d.count), 1);
  const [hover, setHover] = useState<number | null>(null);
  return (
    <figure className="activity" onMouseLeave={() => setHover(null)}>
      <figcaption>
        <b>{t.activity}</b>
        <span className="legend">
          <i className="is-after" /> {t.activityAfter}
          <i className="is-admin" /> {t.activityAdmin}
        </span>
      </figcaption>
      <div className="bars" role="img" aria-label={t.activity}>
        {data.map((d, index) => (
          <span key={index} className={`bar-slot${hover === index ? " is-hover" : ""}`} onMouseEnter={() => setHover(index)} onClick={() => setHover(index)}>
            <span className={`bar ${d.after ? "is-after" : "is-admin"}`} style={{ height: `${Math.max(4, (d.count / max) * 100)}%` }} />
          </span>
        ))}
        {hover !== null && (
          <span className="activity-tip" style={{ left: `${((hover + 0.5) / 24) * 100}%` }}>
            {String(data[hover]!.hour).padStart(2, "0")}.00 · <b>{data[hover]!.count}</b> {t.activityUnit}
          </span>
        )}
      </div>
      <div className="ticks" aria-hidden>
        {data.map((d, index) => (
          <span key={index}>{d.hour % 6 === 0 ? String(d.hour).padStart(2, "0") : ""}</span>
        ))}
      </div>
    </figure>
  );
}

/* ---------- the live feed ---------- */

function feedLine(entry: LogEntry, props: ConsoleProps): { tone: string; text: string; strong?: string } {
  const { t, lang } = props;
  const who = entry.who ?? t.visitor;
  switch (entry.kind) {
    case "answer":
      return entry.detail ? { tone: "bot", text: `${t.feed.answer} ${entry.detail}`, strong: who } : { tone: "bot", text: t.feed.answerPlain, strong: who };
    case "cart":
      return { tone: "bot", text: `${t.feed.cart}: ${entry.detail}`, strong: who };
    case "shipping":
      return { tone: "bot", text: `${t.feed.shipping} ${entry.detail}`, strong: who };
    case "order":
      return { tone: "order", text: `${t.feed.order} ${entry.code} · ${who} · ${rupiah(entry.amount ?? 0)}` };
    case "paid":
      return { tone: "paid", text: `${t.feed.paid} ${entry.code} · ${rupiah(entry.amount ?? 0)}` };
    case "packed":
      return { tone: "owner", text: `${t.feed.packed} ${entry.code}` };
    case "shipped":
      return { tone: "owner", text: `${entry.code} · ${t.feed.shipped} ${entry.detail ?? ""}` };
    case "cancelled":
      return { tone: "owner", text: `${entry.code} · ${t.feed.cancelled}` };
    case "reminder":
      return { tone: "owner", text: `${t.feed.reminder} · ${entry.code}` };
    case "handoff":
      return { tone: "warn", text: `${t.feed.handoff}: ${reason(entry.detail ?? "", lang)}`, strong: who };
    case "takeover":
      return { tone: "owner", text: t.feed.takeover, strong: who };
    case "giveback":
      return { tone: "owner", text: t.feed.giveback, strong: who };
    case "admin":
      return { tone: "owner", text: t.feed.admin, strong: who };
    case "stock":
      return { tone: "owner", text: `${t.feed.stock}: ${entry.detail}` };
    case "rule": {
      const name = entry.detail === "cod" ? t.setCod : entry.detail === "freeShipping" ? t.setFree : t.setReseller;
      return { tone: "owner", text: `${entry.on ? t.feed.ruleOn : t.feed.ruleOff}: ${name}` };
    }
  }
}

function Feed(props: ConsoleProps) {
  const { t, log, lang, setTab, onSelect, onOrder } = props;
  return (
    <section className="feed" aria-label={t.feedTitle}>
      <h3>
        {t.feedTitle}
        <span className="live">{t.feedLive}</span>
      </h3>
      {log.length === 0 ? (
        <p className="feed-empty">{t.feedEmpty}</p>
      ) : (
        <ol>
          {log.slice(0, 40).map((entry) => {
            const line = feedLine(entry, props);
            const open = () => {
              if (entry.code) {
                onOrder(entry.code);
                setTab("orders");
              } else if (entry.convId) {
                onSelect(entry.convId);
                setTab("inbox");
              }
            };
            return (
              <li key={entry.id} className={`is-${line.tone}`}>
                <time>{wibClock(entry.at, lang)}</time>
                <i aria-hidden />
                <button type="button" onClick={open} disabled={!entry.code && !entry.convId}>
                  {line.strong ? <b>{line.strong} · </b> : null}
                  {line.text}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
