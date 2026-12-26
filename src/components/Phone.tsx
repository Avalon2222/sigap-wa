"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { paymentLabel } from "@/data/store";
import { rupiah, wibClock } from "@/lib/engine";
import type { Copy } from "@/lib/i18n";
import type { Conv, Lang, World } from "@/lib/types";
import { ChatCard, vaNumber } from "./ChatCards";
import { IconBack, IconCamera, IconCheck, IconClip, IconMic, IconMore, IconPhone, IconSend, IconSmile, IconStore, IconTicks, IconWallet, IconX, ShopAvatar } from "./icons";
import { WaText } from "./WaText";

export type PayState = { code: string; step: "confirm" | "processing" | "done" } | null;

type Props = {
  conv: Conv;
  world: World;
  lang: Lang;
  t: Copy;
  typing: "bot" | "admin" | null;
  locked: boolean;
  draft?: string;
  now: number;
  pay: PayState;
  onSend: (text: string) => void;
  onPay: (code: string) => void;
  onPayConfirm: () => void;
  onPayClose: () => void;
};

export function Phone({ conv, world, lang, t, typing, locked, draft, now, pay, onSend, onPay, onPayConfirm, onPayClose }: Props) {
  const [text, setText] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const lastBot = [...conv.messages].reverse().find((m) => m.from !== "customer");
  const lastBotIndex = lastBot ? conv.messages.lastIndexOf(lastBot) : -1;
  const answered = lastBotIndex === conv.messages.length - 1;
  const count = conv.messages.length;

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const toEnd = () => el.scrollTo({ top: el.scrollHeight, behavior: count > 1 ? "smooth" : "auto" });
    toEnd();
    // Cards with photos grow a little after they load.
    const later = window.setTimeout(toEnd, 260);
    return () => window.clearTimeout(later);
  }, [count, typing]);

  const shown = draft ?? text;

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value || locked) return;
    onSend(value);
    setText("");
  }

  const status = typing === "admin" ? t.adminTyping : typing === "bot" ? t.typing : conv.messages.length ? t.online : t.businessAccount;
  const orders = world.orders.filter((o) => o.convId === conv.id);
  const suggestions = conv.handoff || conv.flag ? t.suggestionsHandoff : orders.some((o) => o.status === "awaiting") ? t.suggestionsAwaiting : orders.length && !conv.cart.length ? t.suggestionsOrdered : t.suggestions;
  const payOrder = pay ? world.orders.find((o) => o.code === pay.code) : undefined;

  return (
    <div className="phone" role="region" aria-label={t.phoneFrame}>
      <div className="phone-screen">
        <div className="phone-status" aria-hidden>
          <span>{wibClock(now, lang)}</span>
          <span className="phone-cam" />
          <span className="phone-sys">
            <svg width="16" height="12" viewBox="0 0 16 12">
              <path d="M8 2.200c2.300 0 4.400.9 6 2.400l1-1.100A10.300 10.300 0 008 .7C5.300.7 2.800 1.800 1 3.500l1 1.100a8.700 8.700 0 016-2.400zm0 3.100c1.500 0 2.800.6 3.800 1.500l1-1.100A7.100 7.100 0 008 3.800c-1.800 0-3.500.7-4.800 1.900l1 1.100A5.500 5.500 0 018 5.300zm0 3.100c-.8 0-1.500.300-2 .8l2 2.200 2-2.200c-.5-.5-1.200-.8-2-.8z" fill="currentColor" />
            </svg>
            <svg width="15" height="12" viewBox="0 0 15 12">
              <path d="M0 12h2.500V8.500H0zm4 0h2.500V6H4zm4 0h2.500V3.500H8zm4 0h2.500V.5H12z" fill="currentColor" />
            </svg>
            <svg width="22" height="12" viewBox="0 0 22 12">
              <rect x=".5" y=".5" width="19" height="11" rx="3" fill="none" stroke="currentColor" opacity=".45" />
              <rect x="2" y="2" width="14" height="8" rx="1.800" fill="currentColor" />
              <rect x="20.500" y="4" width="1.500" height="4" rx=".75" fill="currentColor" opacity=".45" />
            </svg>
          </span>
        </div>

        <header className="wa-head">
          <IconBack size={22} />
          <ShopAvatar size={36} />
          <div className="wa-who">
            <b>Rinai Hijab</b>
            <span className={typing ? "is-typing" : ""}>{status}</span>
          </div>
          <IconStore size={21} />
          <IconPhone size={19} />
          <IconMore size={20} />
        </header>

        <div className="wa-body" ref={scroller} aria-live="polite">
          <div className="wa-date">{t.today}</div>
          <div className="wa-notice">
            <p>{t.bizNotice}</p>
            <p>{t.bizDemo}</p>
          </div>

          <div className="wa-row is-them has-tail">
            <div className="wa-bubble">
              <div className="wa-text">
                <WaText text={t.greet} />
              </div>
              <span className="wa-meta">{wibClock(conv.messages[0]?.at ?? now, lang)}</span>
            </div>
            <div className="wa-buttons">
              {t.greetButtons.map(([label, text]) => (
                <button type="button" key={label} disabled={locked || conv.messages.length > 0} onClick={() => onSend(text!)}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {conv.messages.map((message, index) => {
            const mine = message.from === "customer";
            const activeButtons = index === lastBotIndex && answered && !locked;
            const tail = index === 0 || (conv.messages[index - 1]!.from === "customer") !== mine;
            return (
              <div key={message.id} className={`wa-row ${mine ? "is-me" : "is-them"}${tail ? " has-tail" : ""}`}>
                <div className={`wa-bubble${message.cards?.length ? " has-cards" : ""}${message.from === "admin" ? " is-admin" : ""}`}>
                  {message.from === "admin" && <span className="wa-author">{t.byAdmin}</span>}
                  {message.text && (
                    <div className="wa-text">
                      <WaText text={message.text} />
                    </div>
                  )}
                  {message.cards?.map((card, cardIndex) => (
                    <ChatCard key={cardIndex} card={card} world={world} lang={lang} t={t} onSend={onSend} onPay={onPay} disabled={locked} />
                  ))}
                  <span className="wa-meta">
                    {wibClock(message.at, lang)}
                    {mine && <IconTicks read={index < conv.messages.length - 1 || typing !== null} />}
                  </span>
                </div>
                {message.buttons?.length ? (
                  <div className="wa-buttons">
                    {message.buttons.map((button) => (
                      <button type="button" key={button.label} disabled={!activeButtons} onClick={() => onSend(button.text)}>
                        {button.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}

          {typing && (
            <div className="wa-row is-them has-tail">
              <div className="wa-bubble wa-dots" aria-label={status}>
                <i />
                <i />
                <i />
              </div>
            </div>
          )}
        </div>

        <div className="wa-suggest" aria-label={t.tryAsking}>
          <span>{t.tryAsking}</span>
          <div>
            {suggestions.map((suggestion) => (
              <button type="button" key={suggestion} disabled={locked} onClick={() => onSend(suggestion)}>
                {suggestion}
              </button>
            ))}
          </div>
        </div>

        <form className="wa-input" onSubmit={submit}>
          <div className="wa-field">
            <IconSmile size={22} />
            <input value={shown} onChange={(event) => setText(event.target.value)} placeholder={t.placeholder} aria-label={t.placeholder} maxLength={400} readOnly={locked} enterKeyHint="send" autoComplete="off" />
            <IconClip size={20} />
            {!shown && <IconCamera size={21} />}
          </div>
          <button type="submit" className="wa-send" aria-label={t.send} disabled={locked && !draft}>
            {shown.trim() ? <IconSend size={19} /> : <IconMic size={20} />}
          </button>
        </form>

        {pay && payOrder && (
          <div className="pay" role="dialog" aria-modal="false" aria-label={t.payTitle}>
            <button type="button" className="pay-scrim" aria-label={t.payClose} onClick={onPayClose} tabIndex={-1} />
            <div className={`pay-sheet is-${pay.step}`}>
              <div className="pay-grip" aria-hidden />
              {pay.step === "done" ? (
                <div className="pay-done">
                  <span className="pay-check">
                    <IconCheck size={26} />
                  </span>
                  <b>{t.paySuccess}</b>
                  <strong>{rupiah(payOrder.total)}</strong>
                  <small>{t.paySuccessNote}</small>
                </div>
              ) : (
                <>
                  <div className="pay-top">
                    <b>{t.payTitle}</b>
                    <button type="button" aria-label={t.payClose} onClick={onPayClose} disabled={pay.step !== "confirm"}>
                      <IconX size={18} />
                    </button>
                  </div>
                  <div className="pay-amount">
                    <small>
                      {t.payTo} {t.payMerchant} · {payOrder.code}
                    </small>
                    <strong>{rupiah(payOrder.total)}</strong>
                  </div>
                  <div className="pay-source">
                    <IconWallet size={20} />
                    <span>
                      <b>{payOrder.payment === "qris" ? t.payWallet : t.payBank}</b>
                      <small>{payOrder.payment === "qris" ? t.payBalance : `${paymentLabel.transfer[lang]} · VA ${vaNumber(payOrder)}`}</small>
                    </span>
                  </div>
                  <button type="button" className="pay-go" onClick={onPayConfirm} disabled={pay.step !== "confirm"} data-spot={pay.step === "confirm" && locked ? "true" : undefined}>
                    {pay.step === "processing" ? (
                      <>
                        <i className="spinner" aria-hidden /> {t.payProcessing}
                      </>
                    ) : (
                      `${t.payConfirm} ${rupiah(payOrder.total)}`
                    )}
                  </button>
                  <p className="pay-note">{t.payDisclaimer}</p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
