"use client";

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { findProduct } from "@/data/catalog";
import { cityLabel } from "@/data/store";
import { REPO_URL, STUDIO_URL } from "@/lib/i18n";
import type { Copy } from "@/lib/i18n";
import { interpret, quickTurn } from "@/lib/quick";
import { traceSteps } from "@/lib/trace";
import type { Action, Card, Conv, Lang, World } from "@/lib/types";
import { IconArrow, IconArrowRight, IconChat, IconCheck, IconGithub, IconShield } from "./icons";
import { WaText } from "./WaText";

function blankConv(lang: Lang): Conv {
  return { id: "xray", name: "", phone: "", live: false, lang, cart: [], customer: {}, stage: "browse", handoff: false, unread: 0, messages: [], tags: [] };
}

function actionText(action: Action): string {
  const { type, ...rest } = action;
  const args = Object.entries(rest)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join(", ");
  return `${type}(${args})`;
}

function cardName(card: Card, t: Copy): string | null {
  switch (card.type) {
    case "catalog":
      return t.catalogLabel;
    case "product":
      return findProduct(card.id)?.short ?? card.id;
    case "colour":
      return `${t.colourOf} ${card.colour}`;
    case "cart":
      return t.cart;
    case "shipping":
      return `${t.shipping} ${cityLabel(card.city)}`;
    case "invoice":
      return t.invoice;
    case "status":
      return t.orderStatus;
    case "handoff":
      return t.handoffCard;
  }
}

/** One message taken apart: what was asked, which actions it became, what the shop system answered, what was sent back. */
export function XRay({ t, lang, world, now, onAsk }: { t: Copy; lang: Lang; world: World; now: number; onAsk: (text: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const message = text ?? t.howExamples[0]!;
  const result = useMemo(() => {
    const conv = blankConv(lang);
    const plan = interpret(message, conv, world);
    const turn = quickTurn(message, conv, world, now, lang);
    return { actions: plan.actions, steps: traceSteps({ actions: plan.actions, results: turn.results }, lang), reply: turn.text, cards: turn.cards };
  }, [message, world, lang, now]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (draft.trim()) setText(draft.trim().slice(0, 200));
  }

  return (
    <section className="sec xray" id="how">
      <header className="sec-head">
        <p className="eyebrow">{t.howEyebrow}</p>
        <h2>{t.howTitle}</h2>
        <p>{t.howLead}</p>
      </header>
      <div className="xray-pick">
        {t.howExamples.map((example) => (
          <button
            type="button"
            key={example}
            className={message === example ? "is-on" : ""}
            onClick={() => {
              setText(example);
              setDraft("");
            }}
          >
            {example}
          </button>
        ))}
        <form onSubmit={submit}>
          <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={t.howInput} aria-label={t.howInput} maxLength={200} autoComplete="off" />
          <button type="submit" className="btn btn-ink" disabled={!draft.trim()}>
            {t.howRun}
          </button>
        </form>
      </div>
      <ol className="xray-flow" aria-live="polite">
        <li>
          <span className="xray-n">01</span>
          <b>{t.howStep1}</b>
          <small>{t.howStep1Sub}</small>
          <div className="xray-box is-in">{message}</div>
        </li>
        <li>
          <span className="xray-n">02</span>
          <b>{t.howStep2}</b>
          <small>{t.howStep2Sub}</small>
          <div className="xray-box is-code">{result.actions.length ? result.actions.map((action, index) => <code key={index}>{actionText(action)}</code>) : <span>{t.howNoAction}</span>}</div>
        </li>
        <li>
          <span className="xray-n">03</span>
          <b>{t.howStep3}</b>
          <small>{t.howStep3Sub}</small>
          <div className="xray-box is-steps">
            {result.steps.map((step, index) => (
              <p key={index} className={`is-${step.tone}`}>
                <b>{step.label}</b>
                {step.text}
              </p>
            ))}
          </div>
        </li>
        <li>
          <span className="xray-n">04</span>
          <b>{t.howStep4}</b>
          <small>{t.howStep4Sub}</small>
          <div className="xray-box is-out">
            <WaText text={result.reply} />
            {result.cards.length > 0 && (
              <span className="xray-cards">
                {result.cards.map((card, index) => (
                  <em key={index}>{cardName(card, t)}</em>
                ))}
              </span>
            )}
          </div>
        </li>
      </ol>
      <div className="xray-foot">
        <span>{t.howLive}</span>
        <button type="button" className="btn btn-line" onClick={() => onAsk(message)}>
          <IconChat size={14} /> {t.askInChat}
        </button>
      </div>
    </section>
  );
}

export function Safeguards({ t, onAsk }: { t: Copy; onAsk: (text: string) => void }) {
  return (
    <section className="sec safe" id="safe">
      <header className="sec-head">
        <p className="eyebrow">{t.safeEyebrow}</p>
        <h2>{t.safeTitle}</h2>
        <p>{t.safeLead}</p>
      </header>
      <ol className="safe-list">
        {t.safeList.map(([title, text, test], index) => (
          <li key={title}>
            <span className="safe-n">{String(index + 1).padStart(2, "0")}</span>
            <h3>{title}</h3>
            <p>{text}</p>
            <button type="button" className="safe-test" onClick={() => onAsk(test!)}>
              <span>
                {t.safeTest}
                <q>{test}</q>
              </span>
              <IconArrowRight size={16} />
            </button>
          </li>
        ))}
      </ol>
      <ul className="safe-extra">
        {t.safeExtra.map((line) => (
          <li key={line}>
            <IconShield size={16} /> {line}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Real({ t }: { t: Copy }) {
  return (
    <section className="sec real" id="real">
      <header className="sec-head">
        <p className="eyebrow">{t.realEyebrow}</p>
        <h2>{t.realTitle}</h2>
        <p>{t.realLead}</p>
      </header>
      <div className="real-table" role="table">
        <div className="real-row is-head" role="row">
          <span role="columnheader" />
          <span role="columnheader">{t.realDemo}</span>
          <span role="columnheader">{t.realShop}</span>
        </div>
        {t.realRows.map(([name, demo, shop]) => (
          <div className="real-row" role="row" key={name}>
            <b role="rowheader">{name}</b>
            <span role="cell" data-label={t.realDemo}>
              {demo}
            </span>
            <span role="cell" data-label={t.realShop}>
              <IconCheck size={14} /> {shop}
            </span>
          </div>
        ))}
      </div>
      <div className="real-cta">
        <a className="btn btn-ink btn-lg" href={STUDIO_URL} target="_blank" rel="noopener">
          {t.realCta} <IconArrow size={16} />
        </a>
        <span>{t.realNote}</span>
      </div>
    </section>
  );
}

export function Faq({ t }: { t: Copy }) {
  return (
    <section className="sec faq">
      <header className="sec-head">
        <h2>{t.faqTitle}</h2>
      </header>
      <div className="faq-list">
        {t.faq.map(([question, answer]) => (
          <details key={question}>
            <summary>{question}</summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function Footer({ t }: { t: Copy }) {
  return (
    <footer className="foot">
      <p>
        {t.footer} {t.footerPhotos}
      </p>
      <a href={REPO_URL} target="_blank" rel="noopener">
        <IconGithub size={15} /> {t.footerCode}
      </a>
    </footer>
  );
}
