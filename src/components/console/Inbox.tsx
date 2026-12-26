"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { findProduct } from "@/data/catalog";
import { cityLabel } from "@/data/store";
import { wibClock } from "@/lib/engine";
import type { Copy } from "@/lib/i18n";
import { traceSteps } from "@/lib/trace";
import type { Card, Conv } from "@/lib/types";
import { IconAlert, IconBack, IconBolt, IconMoon, IconSend } from "../icons";
import { WaText } from "../WaText";
import { isNight, reason } from "./shared";
import type { ConsoleProps } from "./shared";

function cardLabel(card: Card, t: Copy): string | null {
  switch (card.type) {
    case "catalog":
      return t.catalogLabel;
    case "product":
      return `${findProduct(card.id)?.short ?? card.id}${card.focus ? ` ${card.focus}` : ""}`;
    case "colour":
      return `${t.colourOf} ${card.colour}`;
    case "cart":
      return `${t.cart} · ${card.lines.reduce((s, l) => s + l.qty, 0)} ${t.pcs}`;
    case "shipping":
      return `${t.shipping} ${cityLabel(card.city)}`;
    case "invoice":
      return `${t.invoice} ${card.code}`;
    case "status":
      return `${t.orderStatus} ${card.code}`;
    case "handoff":
      return null;
  }
}

export function Inbox(props: ConsoleProps) {
  const { t, convs, world, selected, threadOpen, onSelect, lang } = props;
  const sorted = [...convs].sort((a, b) => Number(b.live) - Number(a.live) || (b.messages.at(-1)?.at ?? 0) - (a.messages.at(-1)?.at ?? 0));
  const current = convs.find((conv) => conv.id === selected) ?? sorted[0]!;
  return (
    <div className={`inbox${threadOpen ? " is-open" : ""}`}>
      <ul className="inbox-list">
        {sorted.map((conv) => {
          const last = conv.messages.at(-1);
          const order = world.orders.find((o) => o.convId === conv.id && o.status !== "cancelled");
          return (
            <li key={conv.id}>
              <button type="button" className={conv.id === current.id ? "is-on" : ""} aria-current={conv.id === current.id ? "true" : undefined} onClick={() => onSelect(conv.id)}>
                <span className="avatar" data-live={conv.live || undefined}>
                  {conv.live ? "A" : conv.name.replace(/^Bu /, "").slice(0, 1)}
                </span>
                <span className="inbox-main">
                  <span className="inbox-top">
                    <b>{conv.live ? t.you : conv.name}</b>
                    <time>
                      {last && isNight(last.at) ? <IconMoon size={10} /> : null}
                      {last ? wibClock(last.at, lang) : ""}
                    </time>
                  </span>
                  <span className="inbox-preview">{last ? last.text.replace(/[*_~]/g, "").split("\n")[0] : t.youHint}</span>
                  <span className="inbox-tags">
                    {conv.flag && <em className="tag is-warn">{t.needsHuman}</em>}
                    {conv.handoff && <em className="tag is-admin">{t.handled}</em>}
                    {order && <em className={`tag is-${order.status}`}>{order.status === "awaiting" ? t.unpaid : order.code}</em>}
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

function Thread({ conv, t, lang, spot, onTakeOver, onAdminReply, onResolve, onThreadClose }: ConsoleProps & { conv: Conv }) {
  const [text, setText] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const count = conv.messages.length;
  useEffect(() => {
    body.current?.scrollTo({ top: body.current.scrollHeight, behavior: "auto" });
  }, [count, conv.id]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    onAdminReply(conv.id, text.trim());
    setText("");
  }

  return (
    <div className="thread">
      <div className="thread-head">
        <button type="button" className="thread-back" aria-label={t.back} onClick={onThreadClose}>
          <IconBack size={18} />
        </button>
        <div className="thread-who">
          <b>{conv.live ? t.you : conv.name}</b>
          <small>
            {conv.phone}
            {conv.customer.city ? ` · ${cityLabel(conv.customer.city)}` : ""}
          </small>
        </div>
        <div className="thread-actions">
          {conv.flag && !conv.handoff && (
            <button type="button" className="btn btn-quiet" onClick={() => onResolve(conv.id)}>
              {t.resolve}
            </button>
          )}
          <button type="button" className={conv.handoff ? "btn btn-line" : "btn btn-ink"} data-spot={spot === `takeover:${conv.id}` ? "true" : undefined} onClick={() => onTakeOver(conv.id, !conv.handoff)}>
            {conv.handoff ? t.giveBack : t.takeOver}
          </button>
        </div>
      </div>
      {conv.flag && (
        <div className="thread-flag">
          <IconAlert size={14} /> {t.flagged}: <b>{reason(conv.flag, lang)}</b>
        </div>
      )}
      <div className="thread-body" ref={body}>
        {conv.messages.length === 0 && <p className="thread-empty">{t.noMessages}</p>}
        {conv.messages.map((message) => {
          const labels = (message.cards ?? []).map((card) => cardLabel(card, t)).filter(Boolean);
          const steps = message.from === "bot" && message.trace ? traceSteps(message.trace, lang) : [];
          return (
            <div key={message.id} className={`tmsg is-${message.from}`}>
              <div className="tmsg-bubble">
                <WaText text={message.text} />
                {labels.length ? (
                  <span className="tmsg-cards">
                    {labels.map((label, index) => (
                      <em key={index}>{label}</em>
                    ))}
                  </span>
                ) : null}
              </div>
              {steps.length > 0 && (
                <ul className="trace" aria-label={t.traceTitle}>
                  {steps.map((step, index) => (
                    <li key={index} className={`is-${step.tone}`}>
                      <b>{step.label}</b>
                      <span>{step.text}</span>
                    </li>
                  ))}
                </ul>
              )}
              <span className="tmsg-meta">
                {message.from === "bot" && (
                  <span className={`mode is-${message.mode ?? "quick"}`}>
                    <IconBolt size={9} /> Sigap · {message.mode === "ai" ? t.modeAi : t.modeQuick}
                    {message.ms ? ` · ${(message.ms / 1000).toFixed(1)} ${t.seconds}` : ""}
                  </span>
                )}
                {message.from === "admin" && <span className="mode is-admin">{t.byAdmin}</span>}
                <time>{wibClock(message.at, lang)}</time>
              </span>
            </div>
          );
        })}
      </div>
      <div className="thread-foot">
        <p className="thread-hint">{conv.handoff ? t.takeOverHint : t.botHint}</p>
        <div className="thread-quick">
          {t.quickReplies.map((reply) => (
            <button type="button" key={reply} onClick={() => onAdminReply(conv.id, reply)}>
              {reply}
            </button>
          ))}
        </div>
        <form className="thread-reply" onSubmit={submit}>
          <input value={text} onChange={(event) => setText(event.target.value)} placeholder={t.replyAs} aria-label={t.replyAs} maxLength={400} autoComplete="off" />
          <button type="submit" className="btn btn-ink" disabled={!text.trim()} aria-label={t.send}>
            <IconSend size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}
