"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Settings } from "@/data/store";
import { advanceOrder, stockOf } from "@/lib/engine";
import { COPY, STUDIO_URL } from "@/lib/i18n";
import { notifyStatus } from "@/lib/notify";
import { detectLang } from "@/lib/nlu";
import { aiTurn, interpret, quickTurn } from "@/lib/quick";
import type { Turn } from "@/lib/quick";
import { newId, seed } from "@/lib/seed";
import type { ChatApiReply, Conv, Lang, Msg, World } from "@/lib/types";
import { Console } from "./Console";
import type { Brain, ConsoleTab } from "./Console";
import { IconArrow, IconBolt, IconChart, IconChat, IconGithub, IconPlay, IconReset, IconStop, Mark } from "./icons";
import { Phone } from "./Phone";

type State = { v: 1; created: number; lang: Lang; world: World; convs: Conv[] };
type Toast = { id: string; text: string; tone: "order" | "warn" | "good" };

const STORAGE_KEY = "sigap-wa:v1";
const FRESH_FOR = 6 * 3600_000;
const REPO_URL = "https://github.com/Avalon2222/sigap-wa";

function liveConv(lang: Lang): Conv {
  return { id: "live", name: "Kamu", phone: "+62 812-0000-DEMO", live: true, lang, cart: [], customer: {}, stage: "browse", handoff: false, unread: 0, messages: [], tags: [] };
}

function initial(lang: Lang, now: number): State {
  const s = seed(now);
  return { v: 1, created: now, lang, world: s.world, convs: [liveConv(lang), ...s.convs] };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const SCENARIO: Record<Lang, (string | { owner: true })[]> = {
  id: [
    "Halo kak, pashmina ceruty sage masih ada?",
    "Mau 2 ya kak, sama inner ninja hitam 1",
    "Ongkir ke Bandung berapa kak?",
    "Checkout",
    "Laras",
    "Jl. Dago Asri No. 14, Coblong, Bandung",
    "Bayar pakai QRIS",
    "Sudah bayar",
    { owner: true },
    { owner: true },
  ],
  en: [
    "Hi! Is the ceruty shawl in sage still available?",
    "I'd like 2 please, plus 1 black inner ninja",
    "How much is shipping to Bandung?",
    "Checkout",
    "Laras",
    "Jl. Dago Asri No. 14, Coblong, Bandung",
    "Pay with QRIS",
    "I have paid",
    { owner: true },
    { owner: true },
  ],
};

export function Demo() {
  const [state, setState] = useState<State | null>(null);
  const ref = useRef<State | null>(null);
  const [now, setNow] = useState(0);
  const [brain, setBrain] = useState<Brain>("unknown");
  const [typing, setTyping] = useState<"bot" | "admin" | null>(null);
  const [view, setView] = useState<"chat" | "console">("chat");
  const [unseen, setUnseen] = useState(0);
  const [tab, setTab] = useState<ConsoleTab>("inbox");
  const [selected, setSelected] = useState("live");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const cancel = useRef(false);
  const brainRef = useRef<Brain>("unknown");
  const viewRef = useRef(view);
  viewRef.current = view;

  const commit = useCallback((update: (s: State) => State) => {
    if (!ref.current) return;
    ref.current = update(ref.current);
    setState(ref.current);
  }, []);

  /* ---------- start: restore or seed ---------- */
  useEffect(() => {
    const t0 = Date.now();
    let lang: Lang = "id";
    let restored: State | null = null;
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("lang");
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null") as State | null;
      if (saved?.lang === "en" || saved?.lang === "id") lang = saved.lang;
      if (fromUrl === "en" || fromUrl === "id") lang = fromUrl;
      if (saved?.v === 1 && t0 - saved.created < FRESH_FOR && Array.isArray(saved.convs) && saved.world?.stock) restored = { ...saved, lang };
    } catch {
      /* a blocked or broken store just means a fresh start */
    }
    const start = restored ?? initial(lang, t0);
    ref.current = start;
    setState(start);
    setNow(t0);
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!state) return;
    document.documentElement.lang = state.lang;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        /* storage full or blocked: the demo still works for this visit */
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [state]);

  const toast = useCallback((text: string, tone: Toast["tone"]) => {
    const id = newId("t");
    setToasts((list) => [...list.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((list) => list.filter((item) => item.id !== id)), 4200);
    if (viewRef.current === "chat") setUnseen((n) => n + 1);
  }, []);

  /* ---------- customer messages ---------- */

  const process = useCallback(
    async (text: string, opts: { quickOnly?: boolean } = {}) => {
      const s0 = ref.current;
      if (!s0) return;
      const t = COPY[s0.lang];
      const sentAt = Date.now();
      const said: Msg = { id: newId("c"), from: "customer", text, at: sentAt };
      commit((s) => ({ ...s, convs: s.convs.map((c) => (c.live ? { ...c, lang: detectLang(text) ?? c.lang, messages: [...c.messages, said] } : c)) }));

      const s1 = ref.current!;
      const conv = s1.convs.find((c) => c.live)!;
      if (conv.handoff) {
        commit((s) => ({ ...s, convs: s.convs.map((c) => (c.live ? { ...c, unread: c.unread + 1 } : c)) }));
        toast(`${t.you}: ${text.slice(0, 40)}`, "warn");
        return;
      }

      setTyping("bot");
      const lastBot = [...conv.messages].reverse().find((m) => m.from !== "customer");
      const isButton = Boolean(lastBot?.buttons?.some((button) => button.text === text));
      const plan = interpret(text, conv, s1.world);
      const quickOnly = opts.quickOnly || isButton || plan.actions.some((a) => a.type === "paid") || brainRef.current === "quick";

      let turn: Turn | null = null;
      let mode: "ai" | "quick" = "quick";
      if (!quickOnly) {
        try {
          const history = conv.messages.slice(-12).map((m) => ({ role: m.from === "customer" ? "user" : "assistant", content: m.text }));
          const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: history,
              lang: conv.lang,
              cart: conv.cart,
              customer: conv.customer,
              stage: conv.stage,
              stock: s1.world.stock,
              settings: s1.world.settings,
              orders: s1.world.orders.filter((o) => o.convId === conv.id).map((o) => ({ code: o.code, status: o.status, total: o.total })),
            }),
            signal: AbortSignal.timeout(24_000),
          });
          const data = (await response.json()) as ChatApiReply;
          if (data.mode === "ai") {
            const latest = ref.current!;
            turn = aiTurn(data.reply, data.actions, text, latest.convs.find((c) => c.live)!, latest.world, Date.now(), latest.lang);
            mode = "ai";
            setBrain("ai");
            brainRef.current = "ai";
          } else if (data.mode === "unavailable" && data.reason === "no_key") {
            setBrain("quick");
            brainRef.current = "quick";
          }
        } catch {
          /* network trouble: the quick mode answers */
        }
      }
      const latest = ref.current!;
      if (!turn) turn = quickTurn(text, latest.convs.find((c) => c.live)!, latest.world, Date.now(), latest.lang);

      const elapsed = Date.now() - sentAt;
      const minimum = 650 + Math.min(900, turn.text.length * 4);
      if (elapsed < minimum) await sleep(minimum - elapsed);
      const at = Date.now();
      const reply: Msg = { id: newId("b"), from: "bot", text: turn.text, at, cards: turn.cards, buttons: turn.buttons, mode, ms: at - sentAt };

      const before = ref.current!;
      const done = turn;
      commit((s) => ({
        ...s,
        world: done.world,
        convs: s.convs.map((c) => (c.live ? { ...done.conv, messages: [...c.messages, reply], unread: c.unread } : c)),
      }));
      setTyping(null);

      // Tell the owner what just happened.
      const newOrder = done.world.orders.find((o) => !before.world.orders.some((b) => b.code === o.code));
      if (newOrder) {
        setFresh(newOrder.code);
        toast(`${t.newOrderToast} ${newOrder.code}`, "order");
      }
      const paid = done.results.find((r) => r.kind === "paid" && r.ok && !r.already);
      if (paid && paid.kind === "paid") toast(`${t.paidToast} ${paid.code}`, "good");
      if (done.results.some((r) => r.kind === "handoff")) toast(t.handoffToast, "warn");
    },
    [commit, toast],
  );

  const send = useCallback(
    (text: string, opts?: { quickOnly?: boolean }) => {
      const run = chain.current.then(() => process(text, opts));
      chain.current = run.catch(() => undefined);
      return run;
    },
    [process],
  );

  /* ---------- owner actions ---------- */

  const advance = useCallback(
    (code: string) => {
      const s = ref.current;
      if (!s) return;
      const at = Date.now();
      const moved = advanceOrder(s.world, code, at);
      if (!moved.order) return;
      const owner = s.convs.find((c) => c.id === moved.order!.convId);
      const note = owner ? notifyStatus(moved.order, owner.lang, at) : undefined;
      commit((x) => ({
        ...x,
        world: moved.world,
        convs: x.convs.map((c) => (c.id === moved.order!.convId && note ? { ...c, stage: c.stage === "awaiting" ? "browse" : c.stage, messages: [...c.messages, { ...note, id: newId("n") }] } : c)),
      }));
    },
    [commit],
  );

  const setSetting = useCallback((key: keyof Settings, value: boolean) => commit((s) => ({ ...s, world: { ...s.world, settings: { ...s.world.settings, [key]: value } } })), [commit]);

  const changeStock = useCallback(
    (product: string, variant: string, delta: number) =>
      commit((s) => ({
        ...s,
        world: { ...s.world, stock: { ...s.world.stock, [product]: { ...s.world.stock[product], [variant]: Math.max(0, Math.min(999, stockOf(s.world.stock, product, variant) + delta)) } } },
      })),
    [commit],
  );

  const takeOver = useCallback(
    (id: string, on: boolean) => commit((s) => ({ ...s, convs: s.convs.map((c) => (c.id === id ? { ...c, handoff: on, flag: on ? undefined : c.flag, unread: 0 } : c)) })),
    [commit],
  );

  const adminReply = useCallback(
    async (id: string, text: string) => {
      const live = ref.current?.convs.find((c) => c.id === id)?.live;
      if (live) {
        setTyping("admin");
        await sleep(700);
      }
      const message: Msg = { id: newId("a"), from: "admin", text, at: Date.now() };
      commit((s) => ({ ...s, convs: s.convs.map((c) => (c.id === id ? { ...c, handoff: true, flag: undefined, unread: 0, messages: [...c.messages, message] } : c)) }));
      if (live) setTyping(null);
    },
    [commit],
  );

  const resolve = useCallback((id: string) => commit((s) => ({ ...s, convs: s.convs.map((c) => (c.id === id ? { ...c, flag: undefined, unread: 0 } : c)) })), [commit]);

  const select = useCallback(
    (id: string) => {
      setSelected(id);
      commit((s) => ({ ...s, convs: s.convs.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) }));
    },
    [commit],
  );

  /* ---------- scenario ---------- */

  const play = useCallback(async () => {
    const s = ref.current;
    if (!s || running) return;
    cancel.current = false;
    setRunning(true);
    setView("chat");
    setSelected("live");
    commit((x) => ({ ...x, convs: x.convs.map((c) => (c.live ? liveConv(x.lang) : c)) }));
    const wide = window.matchMedia("(min-width: 1080px)").matches;
    try {
      for (const step of SCENARIO[s.lang]) {
        if (cancel.current) break;
        if (typeof step === "string") {
          for (let i = 1; i <= step.length; i++) {
            if (cancel.current) break;
            setDraft(step.slice(0, i));
            await sleep(step.length > 30 ? 16 : 28);
          }
          if (cancel.current) break;
          await sleep(250);
          setDraft(undefined);
          await send(step, { quickOnly: true });
          await sleep(1100);
        } else {
          const order = ref.current!.world.orders.find((o) => o.convId === "live");
          if (!order) continue;
          if (wide) setTab("orders");
          await sleep(1300);
          if (cancel.current) break;
          setFresh(order.code);
          advance(order.code);
          await sleep(1400);
        }
      }
    } finally {
      setDraft(undefined);
      setRunning(false);
      if (wide) window.setTimeout(() => setTab("inbox"), 2500);
    }
  }, [advance, commit, running, send]);

  const reset = useCallback(() => {
    cancel.current = true;
    const lang = ref.current?.lang ?? "id";
    const fresh = initial(lang, Date.now());
    ref.current = fresh;
    setState(fresh);
    setSelected("live");
    setTab("inbox");
    setFresh(null);
    setUnseen(0);
  }, []);

  const stageRef = useRef<HTMLDivElement>(null);
  const showView = useCallback((next: "chat" | "console") => {
    setView(next);
    if (next === "console") setUnseen(0);
    // Keep the switch and the top of the view on screen together.
    const el = stageRef.current;
    if (el && el.getBoundingClientRect().top < 0) window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 76, behavior: "smooth" });
  }, []);

  const setLang = useCallback(
    (lang: Lang) => {
      commit((s) => ({ ...s, lang, convs: s.convs.map((c) => (c.live && !c.messages.length ? { ...c, lang } : c)) }));
      const url = new URL(window.location.href);
      url.searchParams.set("lang", lang);
      window.history.replaceState(null, "", url);
    },
    [commit],
  );

  if (!state) return <div className="boot" aria-busy="true" />;

  const t = COPY[state.lang];
  const live = state.convs.find((c) => c.live)!;

  return (
    <>
      <div className="concept">
        <span className="concept-tag">{t.conceptTag}</span>
        <span className="concept-text">{t.conceptText}</span>
        <a href={STUDIO_URL} target="_blank" rel="noopener" className="concept-cta">
          {t.conceptCta} <IconArrow size={13} />
        </a>
        <div className="lang" role="group" aria-label="Language">
          <button type="button" aria-pressed={state.lang === "en"} onClick={() => setLang("en")}>
            ENG
          </button>
          <span aria-hidden>|</span>
          <button type="button" aria-pressed={state.lang === "id"} onClick={() => setLang("id")}>
            ID
          </button>
        </div>
      </div>

      <main>
        <section className="hero">
          <div className="hero-copy">
          <div className="brand">
            <Mark size={38} />
            <div>
              <b>Sigap</b>
              <span>{t.tagline}</span>
            </div>
          </div>
          <h1>{t.heroTitle}</h1>
          <p>{t.heroLead}</p>
          </div>
          <div className="hero-actions">
            {running ? (
              <button type="button" className="btn-play is-running" onClick={() => (cancel.current = true)}>
                <IconStop size={15} /> {t.stop}
              </button>
            ) : (
              <button type="button" className="btn-play" onClick={() => void play()}>
                <IconPlay size={15} /> {t.play}
              </button>
            )}
            <button type="button" className="btn-reset" onClick={reset}>
              <IconReset size={15} /> {t.reset}
            </button>
            <span className={`brain-pill is-${brain}`}>
              <IconBolt size={12} /> {brain === "ai" ? "AI" : brain === "quick" ? t.quickBadge : "AI · auto"}
            </span>
          </div>
        </section>

        <div className="switch" role="tablist" aria-label="View">
          <button type="button" role="tab" aria-selected={view === "chat"} onClick={() => showView("chat")}>
            <IconChat size={16} /> {t.tabChat}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "console"}
            onClick={() => showView("console")}
          >
            <IconChart size={16} /> {t.tabConsole}
            {unseen > 0 && <em>{unseen}</em>}
          </button>
        </div>

        <section className={`stage is-${view}`} ref={stageRef}>
          <div className="stage-phone">
            <Phone conv={live} world={state.world} lang={state.lang} t={t} typing={typing} locked={running} draft={draft} now={now || Date.now()} onSend={(text) => void send(text)} />
          </div>
          <div className="stage-console">
            <Console
              t={t}
              lang={state.lang}
              convs={state.convs}
              world={state.world}
              brain={brain}
              now={now || Date.now()}
              tab={tab}
              setTab={setTab}
              selected={selected}
              setSelected={select}
              fresh={fresh}
              onAdvance={advance}
              onSetting={setSetting}
              onStock={changeStock}
              onTakeOver={takeOver}
              onAdminReply={(id, text) => void adminReply(id, text)}
              onResolve={resolve}
            />
          </div>
        </section>

        <section className="how">
          <h2>{t.howTitle}</h2>
          <ol className="how-steps">
            {t.howSteps.map(([title, text], index) => (
              <li key={title}>
                <span className="how-n">{index + 1}</span>
                <b>{title}</b>
                <p>{text}</p>
              </li>
            ))}
          </ol>
          <div className="how-grid">
            <div className="safe">
              <h3>{t.safeTitle}</h3>
              <ul>
                {t.safeList.map(([title, text]) => (
                  <li key={title}>
                    <b>{title}</b>
                    <p>{text}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="real">
              <h3>{t.realTitle}</h3>
              <p>{t.realText}</p>
              <a className="btn-play" href={STUDIO_URL} target="_blank" rel="noopener">
                {t.realCta} <IconArrow size={14} />
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="foot">
        <span>{t.footer}</span>
        <a href={REPO_URL} target="_blank" rel="noopener">
          <IconGithub size={15} /> {t.footerCode}
        </a>
      </footer>

      <div className="toasts" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={`toast is-${item.tone}`}>
            {item.text}
          </div>
        ))}
      </div>
    </>
  );
}
