"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { wibClock } from "@/lib/engine";
import type { Copy } from "@/lib/i18n";
import type { Conv, Lang, World } from "@/lib/types";
import { ChatCard } from "./ChatCards";
import { IconBack, IconClip, IconMic, IconMore, IconPhone, IconSend, IconSmile, IconTicks, IconVideo, ShopAvatar } from "./icons";
import { WaText } from "./WaText";

type Props = {
  conv: Conv;
  world: World;
  lang: Lang;
  t: Copy;
  typing: "bot" | "admin" | null;
  locked: boolean;
  draft?: string;
  now: number;
  onSend: (text: string) => void;
};

export function Phone({ conv, world, lang, t, typing, locked, draft, now, onSend }: Props) {
  const [text, setText] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const lastBot = [...conv.messages].reverse().find((m) => m.from !== "customer");
  const lastBotIndex = lastBot ? conv.messages.lastIndexOf(lastBot) : -1;
  const answered = lastBotIndex === conv.messages.length - 1;

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: conv.messages.length > 1 ? "smooth" : "auto" });
  }, [conv.messages.length, typing]);

  const shown = draft ?? text;

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value || locked) return;
    onSend(value);
    setText("");
  }

  const status = typing === "admin" ? t.adminTyping : typing === "bot" ? t.typing : t.online;

  return (
    <div className="phone" aria-label="Simulasi WhatsApp">
      <div className="phone-screen">
        <div className="phone-status" aria-hidden>
          <span>{wibClock(now, lang)}</span>
          <span className="phone-island" />
          <span className="phone-sys">
            <svg width="17" height="11" viewBox="0 0 17 11">
              <rect x="0" y="7" width="3" height="4" rx="1" fill="currentColor" />
              <rect x="4.5" y="5" width="3" height="6" rx="1" fill="currentColor" />
              <rect x="9" y="2.5" width="3" height="8.5" rx="1" fill="currentColor" />
              <rect x="13.5" y="0" width="3" height="11" rx="1" fill="currentColor" />
            </svg>
            <svg width="24" height="12" viewBox="0 0 24 12">
              <rect x=".5" y=".5" width="20" height="11" rx="3" fill="none" stroke="currentColor" opacity=".5" />
              <rect x="2" y="2" width="15" height="8" rx="2" fill="currentColor" />
              <rect x="21.5" y="4" width="2" height="4" rx="1" fill="currentColor" opacity=".5" />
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
          <IconVideo size={21} />
          <IconPhone size={19} />
          <IconMore size={20} />
        </header>

        <div className="wa-body" ref={scroller} aria-live="polite">
          <div className="wa-date">{t.today}</div>
          <div className="wa-biz">
            <ShopAvatar size={44} />
            <b>{t.bizCardTitle}</b>
            <span>{t.business}</span>
            <p>{t.bizCardText}</p>
            <small>{t.bizCardNote}</small>
          </div>

          {conv.messages.map((message, index) => {
            const mine = message.from === "customer";
            const activeButtons = index === lastBotIndex && answered && !locked;
            return (
              <div key={message.id} className={`wa-row ${mine ? "is-me" : "is-them"}`}>
                <div className={`wa-bubble${message.cards?.length ? " has-cards" : ""}${message.from === "admin" ? " is-admin" : ""}`}>
                  {message.from === "admin" && <span className="wa-author">{t.byAdmin}</span>}
                  {message.text && (
                    <div className="wa-text">
                      <WaText text={message.text} />
                    </div>
                  )}
                  {message.cards?.map((card, cardIndex) => (
                    <ChatCard key={cardIndex} card={card} world={world} lang={lang} t={t} onSend={onSend} disabled={locked} />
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
            <div className="wa-row is-them">
              <div className="wa-bubble wa-dots" aria-label={status}>
                <i />
                <i />
                <i />
              </div>
            </div>
          )}
        </div>

        {!conv.handoff && (
          <div className="wa-suggest" aria-label={t.tryAsking}>
            <span>{t.tryAsking}</span>
            {t.suggestions.map((suggestion) => (
              <button type="button" key={suggestion} disabled={locked} onClick={() => onSend(suggestion)}>
                {suggestion}
              </button>
            ))}
          </div>
        )}

        <form className="wa-input" onSubmit={submit}>
          <div className="wa-field">
            <IconSmile size={22} />
            <input
              value={shown}
              onChange={(event) => setText(event.target.value)}
              placeholder={t.placeholder}
              aria-label={t.placeholder}
              maxLength={400}
              readOnly={locked}
              enterKeyHint="send"
              autoComplete="off"
            />
            <IconClip size={20} />
          </div>
          <button type="submit" className="wa-send" aria-label={t.send} disabled={locked && !draft}>
            {shown.trim() ? <IconSend size={20} /> : <IconMic size={20} />}
          </button>
        </form>
      </div>
    </div>
  );
}
