"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { findProduct, products } from "@/data/catalog";
import { cityLabel, paymentLabel } from "@/data/store";
import type { Settings } from "@/data/store";
import { rupiah, wibClock } from "@/lib/engine";
import type { Copy } from "@/lib/i18n";
import { hourlyActivity } from "@/lib/seed";
import type { Card, Conv, Lang, Order, World } from "@/lib/types";
import { Swatch } from "./Art";
import { IconAlert, IconBolt, IconBox, IconChat, IconInbox, IconLayers, IconMoon, IconSliders, IconTruck } from "./icons";
import { WaText } from "./WaText";

export type ConsoleTab = "inbox" | "orders" | "stock" | "settings";
export type Brain = "unknown" | "ai" | "quick";

type Props = {
  t: Copy;
  lang: Lang;
  convs: Conv[];
  world: World;
  brain: Brain;
  now: number;
  tab: ConsoleTab;
  setTab: (tab: ConsoleTab) => void;
  selected: string;
  setSelected: (id: string) => void;
  fresh: string | null;
  onAdvance: (code: string) => void;
  onSetting: (key: keyof Settings, value: boolean) => void;
  onStock: (product: string, variant: string, delta: number) => void;
  onTakeOver: (id: string, on: boolean) => void;
  onAdminReply: (id: string, text: string) => void;
  onResolve: (id: string) => void;
};

export function Console(props: Props) {
  const { t, convs, world, tab, setTab } = props;
  const flagged = convs.filter((conv) => conv.flag).length;
  const awaiting = world.orders.filter((order) => order.status === "awaiting" || order.status === "paid").length;
  const lowStock = products.reduce((sum, product) => sum + product.variants.filter((v) => (world.stock[product.id]?.[v.name] ?? 0) <= 3).length, 0);
  const tabs: { id: ConsoleTab; label: string; icon: ReactNode; badge?: number; tone?: string }[] = [
    { id: "inbox", label: t.tabInbox, icon: <IconInbox size={17} />, badge: flagged, tone: "warn" },
    { id: "orders", label: t.tabOrders, icon: <IconBox size={17} />, badge: awaiting },
    { id: "stock", label: t.tabStock, icon: <IconLayers size={17} />, badge: lowStock, tone: "soft" },
    { id: "settings", label: t.tabSettings, icon: <IconSliders size={17} /> },
  ];

  return (
    <section className="console" aria-label={t.consoleTitle}>
      <header className="console-head">
        <div>
          <h2>
            {t.consoleTitle} <span className="live-dot">{t.live}</span>
          </h2>
          <p>{t.consoleSub}</p>
        </div>
      </header>
      <Kpis {...props} />
      <Activity {...props} />
      <nav className="console-tabs" role="tablist">
        {tabs.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "is-on" : ""} onClick={() => setTab(item.id)}>
            {item.icon}
            <span>{item.label}</span>
            {item.badge ? <em className={item.tone ? `is-${item.tone}` : ""}>{item.badge}</em> : null}
          </button>
        ))}
      </nav>
      <div className="console-panel" role="tabpanel">
        {tab === "inbox" && <Inbox {...props} />}
        {tab === "orders" && <Orders {...props} />}
        {tab === "stock" && <StockPanel {...props} />}
        {tab === "settings" && <SettingsPanel {...props} />}
      </div>
    </section>
  );
}

/* ---------- numbers at the top ---------- */

function Kpis({ t, convs, world, now, lang }: Props) {
  const activity = useMemo(() => hourlyActivity(convs, now), [convs, now]);
  const chats = activity.reduce((sum, bucket) => sum + bucket.count, 0);
  const times = convs.flatMap((conv) => conv.messages.filter((m) => m.from === "bot" && m.ms).map((m) => m.ms!));
  const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length / 1000 : 0;
  const paid = world.orders.filter((order) => order.status !== "awaiting");
  const revenue = paid.reduce((sum, order) => sum + order.total, 0);
  const night = world.orders.length ? Math.round((world.orders.filter((order) => order.afterHours).length / world.orders.length) * 100) : 0;
  const fmt = (value: number) => value.toLocaleString(lang === "id" ? "id-ID" : "en-US", { maximumFractionDigits: 1 });
  return (
    <div className="kpis">
      <div className="kpi">
        <span>{t.kpiChats}</span>
        <b>{chats}</b>
        <small>{t.kpiChatsSub}</small>
      </div>
      <div className="kpi">
        <span>{t.kpiSpeed}</span>
        <b>
          {fmt(avg)} <i>{lang === "id" ? "dtk" : "s"}</i>
        </b>
        <small>{t.kpiSpeedSub}</small>
      </div>
      <div className="kpi">
        <span>{t.kpiOrders}</span>
        <b>{world.orders.length}</b>
        <small>
          {t.kpiOrdersSub} {rupiah(revenue)}
        </small>
      </div>
      <div className="kpi kpi-night">
        <span>
          <IconMoon size={13} /> {t.kpiNight}
        </span>
        <b>{night}%</b>
        <small>{t.kpiNightSub}</small>
      </div>
    </div>
  );
}

function Activity({ t, convs, now }: Props) {
  const data = useMemo(() => hourlyActivity(convs, now), [convs, now]);
  const max = Math.max(...data.map((d) => d.count), 1);
  const [hover, setHover] = useState<number | null>(null);
  return (
    <figure className="activity" onMouseLeave={() => setHover(null)}>
      <figcaption>
        <span>{t.activity}</span>
        <span className="legend">
          <i className="is-after" /> {t.activityAfter}
          <i className="is-admin" /> {t.activityAdmin}
        </span>
      </figcaption>
      <div className="bars" role="img" aria-label={t.activity}>
        {data.map((d, index) => (
          <button type="button" key={index} tabIndex={-1} aria-hidden onMouseEnter={() => setHover(index)} onClick={() => setHover(index)}>
            <span className={`bar ${d.after ? "is-after" : "is-admin"}`} style={{ height: `${Math.max(4, (d.count / max) * 100)}%`, opacity: hover === null || hover === index ? 1 : 0.45 }} />
          </button>
        ))}
      </div>
      <div className="ticks" aria-hidden>
        {data.map((d, index) => (
          <span key={index}>{index % 3 === 0 ? String(d.hour).padStart(2, "0") : ""}</span>
        ))}
      </div>
      {hover !== null && (
        <div className="activity-tip" style={{ left: `${((hover + 0.5) / 24) * 100}%` }}>
          {String(data[hover]!.hour).padStart(2, "0")}.00 · <b>{data[hover]!.count}</b> chat
        </div>
      )}
    </figure>
  );
}

/* ---------- inbox ---------- */

function cardLabel(card: Card, t: Copy): string | null {
  switch (card.type) {
    case "catalog":
      return `🛍️ ${t.catalogLabel}`;
    case "product":
      return `🧕 ${findProduct(card.id)?.short ?? card.id}${card.focus ? ` · ${card.focus}` : ""}`;
    case "colour":
      return `🎨 ${card.colour}`;
    case "cart":
      return `🛒 ${t.cart} · ${card.lines.reduce((s, l) => s + l.qty, 0)} pcs`;
    case "shipping":
      return `🚚 ${cityLabel(card.city)}`;
    case "invoice":
      return `🧾 ${t.invoice} ${card.code}`;
    case "status":
      return `📦 ${card.code}`;
    case "handoff":
      return `⚠️ ${t.handoffCard}`;
  }
}

function Inbox(props: Props) {
  const { t, convs, world, selected, setSelected, lang } = props;
  const sorted = [...convs].sort((a, b) => Number(b.live) - Number(a.live) || (b.messages.at(-1)?.at ?? 0) - (a.messages.at(-1)?.at ?? 0));
  const current = convs.find((conv) => conv.id === selected) ?? sorted[0]!;
  return (
    <div className="inbox">
      <ul className="inbox-list">
        {sorted.map((conv) => {
          const last = conv.messages.at(-1);
          const order = world.orders.find((o) => o.convId === conv.id);
          return (
            <li key={conv.id}>
              <button type="button" className={conv.id === current.id ? "is-on" : ""} onClick={() => setSelected(conv.id)}>
                <span className="avatar" data-live={conv.live || undefined}>
                  {conv.live ? "★" : conv.name.slice(0, 1)}
                </span>
                <span className="inbox-main">
                  <span className="inbox-top">
                    <b>{conv.live ? t.you : conv.name}</b>
                    <time>{last ? wibClock(last.at, lang) : ""}</time>
                  </span>
                  <span className="inbox-preview">{last ? last.text.replace(/[*_~]/g, "").split("\n")[0] : t.youHint}</span>
                  <span className="inbox-tags">
                    {conv.flag && (
                      <em className="tag is-warn">
                        <IconAlert size={11} /> {t.needsHuman}
                      </em>
                    )}
                    {conv.handoff && <em className="tag is-admin">{t.byAdmin}</em>}
                    {order && <em className={`tag ${order.status === "awaiting" ? "is-soft" : "is-good"}`}>{order.status === "awaiting" ? t.unpaid : `${t.ordered} ${order.code}`}</em>}
                    {last && !conv.live && last.at && <em className="tag is-night">{isNight(last.at) ? <IconMoon size={11} /> : null}</em>}
                  </span>
                </span>
                {conv.unread > 0 && <span className="unread">{conv.unread}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <Thread {...props} conv={current} />
    </div>
  );
}

function isNight(at: number): boolean {
  const hour = new Date(at + 7 * 3600_000).getUTCHours();
  return hour < 8 || hour >= 21;
}

function Thread({ conv, t, lang, onTakeOver, onAdminReply, onResolve }: Props & { conv: Conv }) {
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.parentElement?.scrollTo({ top: end.current.parentElement.scrollHeight, behavior: "smooth" });
  }, [conv.messages.length, conv.id]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    onAdminReply(conv.id, text.trim());
    setText("");
  }

  return (
    <div className="thread">
      <div className="thread-head">
        <div>
          <b>{conv.live ? t.you : conv.name}</b>
          <small>
            {conv.phone}
            {conv.customer.city ? ` · ${cityLabel(conv.customer.city)}` : ""}
          </small>
        </div>
        <div className="thread-actions">
          {conv.flag && (
            <button type="button" className="btn-ghost" onClick={() => onResolve(conv.id)}>
              {t.resolve}
            </button>
          )}
          <button type="button" className={conv.handoff ? "btn-solid is-admin" : "btn-solid"} onClick={() => onTakeOver(conv.id, !conv.handoff)}>
            {conv.handoff ? t.giveBack : t.takeOver}
          </button>
        </div>
      </div>
      {conv.flag && (
        <div className="thread-flag">
          <IconAlert size={14} /> {t.flagged}: <b>{conv.flag}</b>
        </div>
      )}
      <div className="thread-body">
        {conv.messages.length === 0 && <p className="thread-empty">{t.noMessages}</p>}
        {conv.messages.map((message) => (
          <div key={message.id} className={`tmsg is-${message.from}`}>
            <div className="tmsg-bubble">
              <WaText text={message.text} />
              {message.cards?.length ? (
                <span className="tmsg-cards">
                  {message.cards.map((card, index) => (
                    <em key={index}>{cardLabel(card, t)}</em>
                  ))}
                </span>
              ) : null}
            </div>
            <span className="tmsg-meta">
              {message.from === "bot" && (
                <span className={`mode is-${message.mode}`}>
                  <IconBolt size={10} /> {message.mode === "ai" ? t.aiBadge : t.quickBadge}
                  {message.ms ? ` · ${(message.ms / 1000).toFixed(1)}s` : ""}
                </span>
              )}
              {message.from === "admin" && <span className="mode is-admin">{t.byAdmin}</span>}
              {wibClock(message.at, lang)}
            </span>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="thread-reply" onSubmit={submit}>
        <input value={text} onChange={(event) => setText(event.target.value)} placeholder={t.replyAs} aria-label={t.replyAs} maxLength={400} />
        <button type="submit" className="btn-solid" disabled={!text.trim()}>
          <IconChat size={16} />
        </button>
      </form>
      {conv.handoff && <p className="thread-hint">{t.takeOverHint}</p>}
    </div>
  );
}

/* ---------- orders ---------- */

function Orders({ t, world, lang, onAdvance, fresh, setTab, setSelected }: Props) {
  const total = world.orders.filter((o) => o.status !== "awaiting").reduce((sum, order) => sum + order.total, 0);
  if (!world.orders.length) return <p className="empty">{t.ordersEmpty}</p>;
  return (
    <div className="orders">
      <p className="hint">{t.ordersHint}</p>
      <ul>
        {world.orders.map((order) => (
          <OrderRow key={order.code} order={order} t={t} lang={lang} fresh={fresh === order.code} onAdvance={onAdvance} onOpen={() => (setSelected(order.convId), setTab("inbox"))} />
        ))}
      </ul>
      <p className="orders-total">
        {t.kpiOrdersSub}: <b>{rupiah(total)}</b>
      </p>
    </div>
  );
}

function OrderRow({ order, t, lang, fresh, onAdvance, onOpen }: { order: Order; t: Copy; lang: Lang; fresh: boolean; onAdvance: (code: string) => void; onOpen: () => void }) {
  const next = order.status !== "shipped";
  return (
    <li className={`order${fresh ? " is-fresh" : ""}`}>
      <div className="order-top">
        <button type="button" className="order-code" onClick={onOpen}>
          {order.code}
        </button>
        <span className={`pill is-${order.status}`}>{t.status[order.status]}</span>
        {order.afterHours && (
          <span className="pill is-night" title={t.orderNight}>
            <IconMoon size={11} /> {wibClock(order.createdAt, lang)}
          </span>
        )}
      </div>
      <div className="order-who">
        <b>{order.name}</b> · {cityLabel(order.city)} · {paymentLabel[order.payment][lang]}
      </div>
      <ul className="order-lines">
        {order.lines.map((line) => {
          const product = findProduct(line.product)!;
          const variant = product.variants.find((v) => v.name === line.variant);
          return (
            <li key={`${line.product}-${line.variant}`}>
              {variant && <Swatch variant={variant} size={9} />} {line.qty}× {product.short} {line.variant}
            </li>
          );
        })}
      </ul>
      <div className="order-foot">
        <b>{rupiah(order.total)}</b>
        {order.resi && (
          <small>
            <IconTruck size={12} /> {order.resi}
          </small>
        )}
        <button type="button" className={next ? "btn-solid" : "btn-ghost"} disabled={!next} onClick={() => onAdvance(order.code)}>
          {t.advance[order.status]}
        </button>
      </div>
    </li>
  );
}

/* ---------- stock ---------- */

function StockPanel({ t, world, onStock }: Props) {
  return (
    <div className="stock">
      <p className="hint">{t.stockHint}</p>
      {products.map((product) => (
        <div className="stock-product" key={product.id}>
          <div className="stock-name">
            <b>{product.name}</b>
            <span>{rupiah(product.price)}</span>
            <button type="button" className="btn-ghost btn-xs" onClick={() => product.variants.forEach((v) => onStock(product.id, v.name, 10))}>
              {t.restock}
            </button>
          </div>
          <div className="stock-variants">
            {product.variants.map((variant) => {
              const n = world.stock[product.id]?.[variant.name] ?? 0;
              return (
                <div key={variant.name} className={`stock-chip${n <= 0 ? " is-out" : n <= 3 ? " is-low" : ""}`}>
                  <Swatch variant={variant} size={12} />
                  <span className="stock-v">{variant.name}</span>
                  <button type="button" aria-label="−1" onClick={() => onStock(product.id, variant.name, -1)} disabled={n <= 0}>
                    −
                  </button>
                  <b>{n}</b>
                  <button type="button" aria-label="+1" onClick={() => onStock(product.id, variant.name, 1)}>
                    +
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- settings ---------- */

function Toggle({ label, sub, on, onChange }: { label: string; sub: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="toggle">
      <span>
        <b>{label}</b>
        <small>{sub}</small>
      </span>
      <input type="checkbox" role="switch" checked={on} onChange={(event) => onChange(event.target.checked)} />
      <i aria-hidden />
    </label>
  );
}

function SettingsPanel({ t, world, onSetting, brain }: Props) {
  return (
    <div className="settings">
      <p className="hint">{t.settingsHint}</p>
      <Toggle label={t.setCod} sub={t.setCodSub} on={world.settings.cod} onChange={(on) => onSetting("cod", on)} />
      <Toggle label={t.setFree} sub={t.setFreeSub} on={world.settings.freeShipping} onChange={(on) => onSetting("freeShipping", on)} />
      <Toggle label={t.setReseller} sub={t.setResellerSub} on={world.settings.reseller} onChange={(on) => onSetting("reseller", on)} />
      <div className="setting-block">
        <b>{t.fixedRules}</b>
        <ul>
          {t.fixedRulesList.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </div>
      <div className="setting-block">
        <b>{t.brain}</b>
        <p className={`brain is-${brain}`}>
          <IconBolt size={13} /> {brain === "ai" ? t.brainAi : brain === "quick" ? t.brainQuick : t.brainUnknown}
        </p>
      </div>
      <div className="setting-block">
        <b>{t.channel}</b>
        <p>{t.channelText}</p>
      </div>
    </div>
  );
}
