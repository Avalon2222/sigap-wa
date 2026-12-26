"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { findProduct } from "@/data/catalog";
import type { Settings } from "@/data/store";
import { advanceOrder, cancelOrder, confirmPayment, markReminded, stockOf } from "@/lib/engine";
import { COPY, STUDIO_URL } from "@/lib/i18n";
import { logForOrder, logFromResults, pushLog, whoOf } from "@/lib/log";
import { notifyStatus, reminderMsg } from "@/lib/notify";
import { detectLang } from "@/lib/nlu";
import { aiTurn, interpret, quickTurn } from "@/lib/quick";
import type { Turn } from "@/lib/quick";
import { newId, seed } from "@/lib/seed";
import { CHAPTER_IDS, TOUR, TOUR_NEEDS } from "@/lib/tour";
import type { Beat, ChapterId } from "@/lib/tour";
import type { Action, ChatApiReply, Conv, Lang, LogEntry, Msg, Order, World } from "@/lib/types";
import { Console } from "./console/Console";
import type { Brain, ConsoleTab } from "./console/shared";
import { IconArrow, IconChat, IconHome, IconPlay, IconReset, IconStop, Mark } from "./icons";
import { Phone } from "./Phone";
import type { PayState } from "./Phone";
import { Faq, Footer, Real, Safeguards, XRay } from "./Sections";
import { CaptionBar, TourRail } from "./Tour";
import type { Caption } from "./Tour";

type State = { v: 2; created: number; lang: Lang; world: World; convs: Conv[]; log: LogEntry[]; done: ChapterId[] };
type View = "chat" | "console";
type Jump = { view?: View; tab?: ConsoleTab; order?: string; conv?: string; focus?: boolean };
type Toast = { id: string; text: string; tone: "order" | "warn" | "good" | "info"; go?: Jump; label?: string };

const STORAGE_KEY = "sigap-wa:v2";
const FRESH_FOR = 6 * 3600_000;
/** Thrown inside the guided demo when the visitor presses stop. */
const STOPPED = Symbol("stopped");

function liveConv(lang: Lang): Conv {
  return { id: "live", name: "Demo", phone: "+62 812-0000-0000", live: true, lang, cart: [], customer: {}, stage: "browse", handoff: false, unread: 0, messages: [], tags: [] };
}

function initial(lang: Lang, now: number, done: ChapterId[] = []): State {
  const s = seed(now);
  return { v: 2, created: now, lang, world: s.world, convs: [liveConv(lang), ...s.convs], log: s.log, done };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isWide = () => window.matchMedia("(min-width: 1080px)").matches;

export function Demo() {
  const [state, setState] = useState<State | null>(null);
  const ref = useRef<State | null>(null);
  const [now, setNow] = useState(0);
  const [brain, setBrain] = useState<Brain>("unknown");
  const [typing, setTyping] = useState<"bot" | "admin" | null>(null);
  const [view, setViewState] = useState<View>("chat");
  const [unseen, setUnseen] = useState(0);
  const [tab, setTab] = useState<ConsoleTab>("home");
  const [selected, setSelected] = useState("live");
  const [threadOpen, setThreadOpen] = useState(false);
  const [order, setOrder] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [running, setRunning] = useState<ChapterId | "all" | null>(null);
  const [caption, setCaption] = useState<Caption | null>(null);
  const [spot, setSpot] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const [pay, setPayState] = useState<PayState>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const cancel = useRef(false);
  const runningRef = useRef(false);
  const brainRef = useRef<Brain>("unknown");
  const viewRef = useRef<View>(view);
  const payRef = useRef<PayState>(null);
  const stageRef = useRef<HTMLElement>(null);

  const commit = useCallback((update: (s: State) => State) => {
    if (!ref.current) return;
    ref.current = update(ref.current);
    setState(ref.current);
  }, []);

  const setView = useCallback((next: View) => {
    viewRef.current = next;
    setViewState(next);
    if (next === "console") setUnseen(0);
  }, []);

  const setPay = useCallback((next: PayState) => {
    payRef.current = next;
    setPayState(next);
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
      if (saved?.v === 2 && t0 - saved.created < FRESH_FOR && Array.isArray(saved.convs) && Array.isArray(saved.log) && Array.isArray(saved.done) && saved.world?.stock) restored = { ...saved, lang };
      window.localStorage.removeItem("sigap-wa:v1");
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

  const toast = useCallback((text: string, tone: Toast["tone"], go?: Jump, label?: string) => {
    const id = newId("t");
    setToasts((list) => [...list.slice(-1), { id, text, tone, ...(go ? { go } : {}), ...(label ? { label } : {}) }]);
    window.setTimeout(() => setToasts((list) => list.filter((item) => item.id !== id)), label ? 9000 : 4600);
    if (viewRef.current === "chat" && tone !== "info") setUnseen((n) => n + 1);
  }, []);

  const markDone = useCallback((id: ChapterId) => commit((s) => (s.done.includes(id) ? s : { ...s, done: [...s.done, id] })), [commit]);

  /** Brings the phone or the dashboard on screen when it is scrolled away. */
  const reveal = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    if (isWide()) {
      // Line the dashboard up with the phone, which sticks under the top bar.
      const top = el.querySelector<HTMLElement>(".stage-console")?.getBoundingClientRect().top ?? 76;
      if (Math.abs(top - 76) > 32) window.scrollTo({ top: Math.max(0, window.scrollY + top - 76), behavior: "smooth" });
      return;
    }
    // On a phone the chat and the dashboard sit right under the switch.
    const top = (el.querySelector<HTMLElement>(".switch") ?? el).getBoundingClientRect().top;
    if (Math.abs(top - 56) > 24) window.scrollTo({ top: Math.max(0, window.scrollY + top - 56), behavior: "smooth" });
  }, []);

  const jump = useCallback(
    (go: Jump) => {
      if (go.tab) setTab(go.tab);
      if (go.order) setOrder(go.order);
      if (go.conv) {
        setSelected(go.conv);
        setThreadOpen(true);
      }
      setView(go.view ?? (go.tab ? "console" : viewRef.current));
      reveal();
      if (go.focus && isWide()) window.setTimeout(() => document.querySelector<HTMLInputElement>(".wa-input input")?.focus({ preventScroll: true }), 350);
    },
    [reveal, setView],
  );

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
        // The admin holds this chat: the assistant stays quiet and the message waits in the inbox.
        commit((s) => ({ ...s, convs: s.convs.map((c) => (c.live ? { ...c, unread: c.unread + 1 } : c)) }));
        toast(`${t.you}: ${text.slice(0, 40)}`, "warn", { tab: "inbox", conv: "live" });
        return;
      }

      setTyping("bot");
      const lastBot = [...conv.messages].reverse().find((m) => m.from !== "customer");
      const isButton = Boolean(lastBot?.buttons?.some((button) => button.text === text));
      const plan = interpret(text, conv, s1.world);
      const quickOnly = opts.quickOnly || isButton || plan.actions.some((a) => a.type === "paid") || brainRef.current === "quick";

      let turn: Turn | null = null;
      let mode: "ai" | "quick" = "quick";
      let actions: Action[] = plan.actions;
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
            actions = data.actions;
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
      if (!turn) {
        const current = latest.convs.find((c) => c.live)!;
        actions = interpret(text, current, latest.world).actions;
        turn = quickTurn(text, current, latest.world, Date.now(), latest.lang);
      }

      const elapsed = Date.now() - sentAt;
      const minimum = 600 + Math.min(700, turn.text.length * 3);
      if (elapsed < minimum) await sleep(minimum - elapsed);
      const at = Date.now();
      const done = turn;
      const reply: Msg = { id: newId("b"), from: "bot", text: done.text, at, cards: done.cards, buttons: done.buttons, mode, ms: at - sentAt, trace: { actions, results: done.results } };

      const before = ref.current!;
      commit((s) => ({
        ...s,
        world: done.world,
        convs: s.convs.map((c) => (c.live ? { ...done.conv, messages: [...c.messages, reply], unread: c.unread } : c)),
        log: pushLog(s.log, logFromResults(done.results, done.conv, done.world, at)),
      }));
      setTyping(null);

      // Tell the owner what just happened, and tick the part of the tour the visitor did by hand.
      const newOrder = done.world.orders.find((o) => !before.world.orders.some((b) => b.code === o.code));
      if (newOrder) {
        toast(`${t.toastOrder} ${newOrder.code}`, "order", { tab: "orders", order: newOrder.code });
        markDone("order");
        if (newOrder.payment === "cod") markDone("pay");
      }
      if (done.results.some((r) => r.kind === "show" && r.ok && r.product)) markDone("ask");
      if (done.results.some((r) => r.kind === "handoff")) toast(t.toastHandoff, "warn", { tab: "inbox", conv: "live" });
    },
    [commit, markDone, toast],
  );

  const send = useCallback(
    (text: string, opts?: { quickOnly?: boolean }) => {
      const run = chain.current.then(() => process(text, opts));
      chain.current = run.catch(() => undefined);
      return run;
    },
    [process],
  );

  /** A message sent from a "test in chat" button somewhere on the page. */
  const ask = useCallback(
    (text: string) => {
      if (runningRef.current) return;
      setView("chat");
      reveal();
      void send(text);
    },
    [reveal, send, setView],
  );

  /* ---------- payment ---------- */

  /** A message for the customer about her order, written into her chat. */
  const tell = useCallback(
    (moved: Order, world: World, note: Msg | undefined, entry: LogEntry, releaseStage = false) =>
      commit((s) => ({
        ...s,
        world,
        convs: s.convs.map((c) => (c.id === moved.convId ? { ...c, stage: releaseStage && c.stage === "awaiting" ? "browse" : c.stage, messages: note ? [...c.messages, { ...note, id: newId("n") }] : c.messages } : c)),
        log: pushLog(s.log, [entry]),
      })),
    [commit],
  );

  const settle = useCallback(
    (code: string) => {
      const s = ref.current;
      if (!s) return;
      const at = Date.now();
      const paid = confirmPayment(s.world, code, at);
      if (!paid.order) return;
      const owner = s.convs.find((c) => c.id === paid.order!.convId);
      tell(paid.order, paid.world, owner ? notifyStatus(paid.order, owner.lang, at) : undefined, logForOrder(paid.order, "paid", at), true);
      toast(`${COPY[s.lang].toastPaid} ${code}`, "good", { tab: "orders", order: code });
      if (paid.order.convId === "live") markDone("pay");
    },
    [markDone, tell, toast],
  );

  const startPay = useCallback(
    (code: string) => {
      const found = ref.current?.world.orders.find((o) => o.code === code);
      if (found?.status === "awaiting" && !payRef.current) setPay({ code, step: "confirm" });
    },
    [setPay],
  );

  const confirmPay = useCallback(async () => {
    const current = payRef.current;
    if (!current || current.step !== "confirm") return;
    setPay({ code: current.code, step: "processing" });
    await sleep(1100);
    setPay({ code: current.code, step: "done" });
    // The gateway reports the payment to the shop.
    settle(current.code);
    await sleep(1400);
    setPay(null);
  }, [setPay, settle]);

  const closePay = useCallback(() => {
    if (payRef.current?.step === "confirm") setPay(null);
  }, [setPay]);

  /* ---------- owner actions ---------- */

  const advance = useCallback(
    (code: string) => {
      const s = ref.current;
      const before = s?.world.orders.find((o) => o.code === code);
      if (!s || !before || (before.status !== "paid" && before.status !== "packed")) return;
      const at = Date.now();
      const moved = advanceOrder(s.world, code, at);
      if (!moved.order || moved.order.status === before.status) return;
      const owner = s.convs.find((c) => c.id === moved.order!.convId);
      tell(moved.order, moved.world, owner ? notifyStatus(moved.order, owner.lang, at) : undefined, logForOrder(moved.order, moved.order.status === "packed" ? "packed" : "shipped", at));
      if (moved.order.convId === "live") {
        if (viewRef.current === "console" && !isWide()) toast(COPY[s.lang].toastNotify, "info", { view: "chat" });
        if (moved.order.status === "shipped") markDone("ship");
      }
    },
    [markDone, tell, toast],
  );

  const markPaid = useCallback((code: string) => settle(code), [settle]);

  const remind = useCallback(
    (code: string) => {
      const s = ref.current;
      if (!s) return;
      const at = Date.now();
      const marked = markReminded(s.world, code, at);
      if (!marked.order) return;
      const owner = s.convs.find((c) => c.id === marked.order!.convId);
      tell(marked.order, marked.world, reminderMsg(marked.order, owner?.lang ?? s.lang, at), logForOrder(marked.order, "reminder", at));
      if (marked.order.convId === "live" && !isWide()) toast(COPY[s.lang].toastNotify, "info", { view: "chat" });
    },
    [tell, toast],
  );

  const cancelOne = useCallback(
    (code: string) => {
      const s = ref.current;
      if (!s) return;
      const at = Date.now();
      const gone = cancelOrder(s.world, code, at);
      if (!gone.order) return;
      const owner = s.convs.find((c) => c.id === gone.order!.convId);
      tell(gone.order, gone.world, notifyStatus(gone.order, owner?.lang ?? s.lang, at), logForOrder(gone.order, "cancelled", at), true);
      if (payRef.current?.code === code) setPay(null);
    },
    [setPay, tell],
  );

  const setSetting = useCallback(
    (key: keyof Settings, value: boolean) =>
      commit((s) => ({ ...s, world: { ...s.world, settings: { ...s.world.settings, [key]: value } }, log: pushLog(s.log, [{ id: newId("l"), at: Date.now(), kind: "rule", detail: key, on: value }]) })),
    [commit],
  );

  const changeStock = useCallback(
    (product: string, variant: string, delta: number) =>
      commit((s) => {
        const next = Math.max(0, Math.min(999, stockOf(s.world.stock, product, variant) + delta));
        const name = `${findProduct(product)?.short ?? product} ${variant}`;
        const entry: LogEntry = { id: newId("l"), at: Date.now(), kind: "stock", detail: `${name}: ${next} pcs` };
        // Several taps on the same colour stay one line in the feed.
        const rest = s.log[0]?.kind === "stock" && s.log[0].detail?.startsWith(`${name}:`) ? s.log.slice(1) : s.log;
        return { ...s, world: { ...s.world, stock: { ...s.world.stock, [product]: { ...s.world.stock[product], [variant]: next } } }, log: pushLog(rest, [entry]) };
      }),
    [commit],
  );

  const convLog = useCallback((id: string, kind: "takeover" | "giveback" | "admin"): LogEntry[] => {
    const conv = ref.current?.convs.find((c) => c.id === id);
    if (!conv) return [];
    const who = whoOf(conv);
    return [{ id: newId("l"), at: Date.now(), kind, convId: id, ...(who ? { who } : {}) }];
  }, []);

  const takeOver = useCallback(
    (id: string, on: boolean) => {
      const conv = ref.current?.convs.find((c) => c.id === id);
      if (!conv || conv.handoff === on) return;
      commit((s) => ({ ...s, convs: s.convs.map((c) => (c.id === id ? { ...c, handoff: on, flag: undefined, unread: 0 } : c)), log: pushLog(s.log, convLog(id, on ? "takeover" : "giveback")) }));
    },
    [commit, convLog],
  );

  const adminReply = useCallback(
    async (id: string, text: string) => {
      const conv = ref.current?.convs.find((c) => c.id === id);
      if (!conv) return;
      if (!conv.handoff) takeOver(id, true);
      if (conv.live) {
        setTyping("admin");
        await sleep(700);
      }
      const message: Msg = { id: newId("a"), from: "admin", text, at: Date.now() };
      commit((s) => ({ ...s, convs: s.convs.map((c) => (c.id === id ? { ...c, handoff: true, flag: undefined, unread: 0, messages: [...c.messages, message] } : c)), log: pushLog(s.log, convLog(id, "admin")) }));
      if (conv.live) {
        setTyping(null);
        markDone("human");
        if (viewRef.current === "console" && !isWide() && !runningRef.current) toast(COPY[ref.current!.lang].toastNotify, "info", { view: "chat" });
      }
    },
    [commit, convLog, markDone, takeOver, toast],
  );

  const resolve = useCallback((id: string) => commit((s) => ({ ...s, convs: s.convs.map((c) => (c.id === id ? { ...c, flag: undefined, unread: 0 } : c)) })), [commit]);

  const select = useCallback(
    (id: string) => {
      setSelected(id);
      setThreadOpen(true);
      commit((s) => ({ ...s, convs: s.convs.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) }));
    },
    [commit],
  );

  /* ---------- the guided demo ---------- */

  const liveOrder = (statuses: Order["status"][]): Order | undefined => ref.current?.world.orders.find((o) => o.convId === "live" && statuses.includes(o.status));

  const runBeat = useCallback(
    async (chapter: ChapterId, beat: Beat) => {
      const wide = isWide();
      const pause = async (ms: number) => {
        await sleep(ms);
        if (cancel.current) throw STOPPED;
      };
      const read = () => pause(Math.min(3000, 900 + beat.cap.length * 14));

      if (beat.kind === "say") {
        setView("chat");
        if (wide) setTab(chapter === "human" ? "inbox" : chapter === "pay" ? "orders" : "home");
        for (let i = 1; i <= beat.text.length; i++) {
          setDraft(beat.text.slice(0, i));
          await pause(beat.text.length > 30 ? 13 : 24);
        }
        await pause(220);
        setDraft(undefined);
        const had = new Set(ref.current!.world.orders.map((o) => o.code));
        await send(beat.text, { quickOnly: true });
        if (cancel.current) throw STOPPED;
        const placed = ref.current!.world.orders.find((o) => !had.has(o.code));
        if (placed && wide) {
          setOrder(placed.code);
          setTab("orders");
        }
        await read();
        return;
      }

      if (beat.kind === "pay") {
        const open = liveOrder(["awaiting"]);
        if (!open) return;
        setView("chat");
        if (wide) {
          setOrder(open.code);
          setTab("orders");
        }
        await pause(400);
        setPay({ code: open.code, step: "confirm" });
        await pause(1300);
        await confirmPay();
        if (cancel.current) throw STOPPED;
        await read();
        return;
      }

      // The owner's side: show the control, light it up, then press it.
      const press = async (key: string, act: () => void) => {
        await pause(wide ? 400 : 800);
        setSpot(key);
        await pause(1100);
        act();
        setSpot(null);
        await pause(700);
      };
      if (beat.step === "pack" || beat.step === "ship") {
        const target = liveOrder([beat.step === "pack" ? "paid" : "packed"]);
        if (!target) return;
        setView("console");
        setTab("orders");
        setOrder(target.code);
        await press(`advance:${target.code}`, () => advance(target.code));
        if (!wide) {
          // On a phone the two screens share one place: go and look at what the customer received.
          await pause(500);
          setView("chat");
        }
        await read();
        return;
      }
      if (beat.step === "takeover" || beat.step === "giveback") {
        setView("console");
        setTab("inbox");
        select("live");
        await press("takeover:live", () => takeOver("live", beat.step === "takeover"));
        await read();
        return;
      }
      // The admin's reply.
      setView("console");
      setTab("inbox");
      select("live");
      await pause(600);
      if (!wide) setView("chat");
      await adminReply("live", beat.text ?? "");
      if (cancel.current) throw STOPPED;
      await read();
    },
    [adminReply, advance, confirmPay, select, send, setPay, setView, takeOver],
  );

  const play = useCallback(
    async (target: ChapterId | "all") => {
      if (!ref.current || runningRef.current) return;
      runningRef.current = true;
      cancel.current = false;
      const lang = ref.current.lang;
      await chain.current;

      // Which parts to play: a later part first plays what it depends on.
      let ids: ChapterId[];
      if (target === "all") {
        const fresh = initial(lang, Date.now(), ref.current.done);
        ref.current = fresh;
        setState(fresh);
        setOrder(null);
        ids = CHAPTER_IDS;
      } else if (target === "pay") ids = liveOrder(["awaiting"]) ? ["pay"] : ["order", "pay"];
      else if (target === "ship") ids = liveOrder(["paid", "packed"]) ? ["ship"] : liveOrder(["awaiting"]) ? ["pay", "ship"] : ["order", "pay", "ship"];
      else ids = [target];

      commit((s) => {
        let next = s;
        // A fresh conversation for the parts that start one, and stock for what the customer will order.
        if (ids[0] === "ask" || ids[0] === "order") next = { ...next, convs: next.convs.map((c) => (c.live ? liveConv(lang) : c)) };
        else if (ids[0] === "human") next = { ...next, convs: next.convs.map((c) => (c.live ? { ...c, handoff: false, flag: undefined } : c)) };
        if (ids.includes("order")) {
          const stock = { ...next.world.stock };
          for (const need of TOUR_NEEDS) if (stockOf(stock, need.product, need.variant) < need.qty) stock[need.product] = { ...stock[need.product], [need.variant]: need.qty + 6 };
          next = { ...next, world: { ...next.world, stock } };
        }
        return next;
      });
      setPay(null);
      setSelected("live");
      setRunning(target);
      setView("chat");
      reveal();

      const chapters = TOUR[lang].filter((chapter) => ids.includes(chapter.id));
      const steps = chapters.reduce((sum, chapter) => sum + chapter.beats.length, 0);
      let step = 0;
      try {
        await sleep(450);
        for (const chapter of chapters) {
          for (const beat of chapter.beats) {
            if (cancel.current) throw STOPPED;
            step += 1;
            setCaption({ chapter: chapter.id, index: CHAPTER_IDS.indexOf(chapter.id), title: chapter.title, text: beat.cap, step, steps });
            await runBeat(chapter.id, beat);
          }
          markDone(chapter.id);
        }
        await sleep(600);
        if (target === "all") toast(COPY[lang].tourEnd, "info", { view: "chat", focus: true }, COPY[lang].tourEndGo);
      } catch (error) {
        if (error !== STOPPED) throw error;
      } finally {
        setDraft(undefined);
        setCaption(null);
        setSpot(null);
        setRunning(null);
        if (payRef.current?.step === "confirm") setPay(null);
        runningRef.current = false;
      }
    },
    [commit, markDone, reveal, runBeat, setPay, setView],
  );

  const stop = useCallback(() => {
    cancel.current = true;
  }, []);

  const reset = useCallback(() => {
    cancel.current = true;
    const lang = ref.current?.lang ?? "id";
    const fresh = initial(lang, Date.now());
    ref.current = fresh;
    setState(fresh);
    setSelected("live");
    setThreadOpen(false);
    setOrder(null);
    setTab("home");
    setUnseen(0);
    setPay(null);
    setToasts([]);
    toast(COPY[lang].resetDone, "info");
  }, [setPay, toast]);

  const showView = useCallback(
    (next: View) => {
      setView(next);
      // Keep the switch and the top of the view on screen together.
      const el = stageRef.current?.querySelector<HTMLElement>(".switch");
      if (el && el.getBoundingClientRect().top < 40) window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 56, behavior: "smooth" });
    },
    [setView],
  );

  const trySelf = useCallback(() => jump({ view: "chat", focus: true }), [jump]);

  const setLang = useCallback(
    (lang: Lang) => {
      if (runningRef.current) return;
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
  const clock = now || state.created;
  const locked = running !== null;

  return (
    <div className={`page${locked ? " is-running" : ""}`}>
      <header className="top">
        <a className="brand" href="#top" aria-label="Sigap">
          <Mark size={30} />
          <b>Sigap</b>
        </a>
        <span className="top-tag">
          <span className="full">{t.concept}</span>
          <span className="short">{t.conceptShort}</span>
        </span>
        <nav className="top-nav" aria-label="Sigap">
          <a href="#demo">{t.navDemo}</a>
          <a href="#how">{t.navHow}</a>
          <a href="#safe">{t.navSafe}</a>
          <a href="#real">{t.navReal}</a>
        </nav>
        <div className="lang" role="group" aria-label={t.language}>
          <button type="button" aria-pressed={state.lang === "en"} onClick={() => setLang("en")}>
            ENG
          </button>
          <span aria-hidden>|</span>
          <button type="button" aria-pressed={state.lang === "id"} onClick={() => setLang("id")}>
            ID
          </button>
        </div>
        <a href={STUDIO_URL} target="_blank" rel="noopener" className="btn btn-ink top-cta">
          <span className="full">{t.cta}</span>
          <span className="short">{t.ctaShort}</span>
          <IconArrow size={14} />
        </a>
      </header>

      <main id="top">
        <section className={`stage is-${view}`} id="demo" ref={stageRef}>
          <div className="stage-intro">
            <p className="eyebrow">{t.eyebrow}</p>
            <h1>
              <span>{t.heroA}</span> <mark>{t.heroB}</mark> <span>{t.heroC}</span>
            </h1>
            <p className="lead">{t.heroLead}</p>
            <div className="hero-actions">
              {locked ? (
                <button type="button" className="btn btn-ink btn-lg" onClick={stop}>
                  <IconStop size={14} /> {t.stop}
                </button>
              ) : (
                <button type="button" className="btn btn-ink btn-lg" onClick={() => void play("all")}>
                  <IconPlay size={14} /> {t.play}
                </button>
              )}
              <button type="button" className="btn btn-line btn-lg" onClick={trySelf} disabled={locked}>
                {t.trySelf}
              </button>
              <button type="button" className="btn btn-quiet" onClick={reset}>
                <IconReset size={14} /> {t.reset}
              </button>
            </div>
            <TourRail t={t} chapters={TOUR[state.lang]} done={state.done} active={caption?.chapter ?? null} locked={locked} onPlay={(id) => void play(id)} />
          </div>

          <div className="switch" role="tablist" aria-label={t.navDemo}>
            <button type="button" role="tab" aria-selected={view === "chat"} onClick={() => showView("chat")}>
              <IconChat size={15} /> {t.tabChat}
            </button>
            <button type="button" role="tab" aria-selected={view === "console"} onClick={() => showView("console")}>
              <IconHome size={15} /> {t.tabConsole}
              {unseen > 0 && <em>{unseen}</em>}
            </button>
          </div>

          <div className="stage-phone">
            <Phone conv={live} world={state.world} lang={state.lang} t={t} typing={typing} locked={locked} draft={draft} now={clock} pay={pay} onSend={(text) => void send(text)} onPay={startPay} onPayConfirm={() => void confirmPay()} onPayClose={closePay} />
          </div>
          <div className="stage-console">
            <Console
              t={t}
              lang={state.lang}
              convs={state.convs}
              world={state.world}
              log={state.log}
              brain={brain}
              now={clock}
              tab={tab}
              setTab={setTab}
              selected={selected}
              threadOpen={threadOpen}
              onSelect={select}
              onThreadClose={() => setThreadOpen(false)}
              order={order}
              onOrder={setOrder}
              spot={spot}
              onAdvance={advance}
              onMarkPaid={markPaid}
              onRemind={remind}
              onCancel={cancelOne}
              onSetting={setSetting}
              onStock={changeStock}
              onTakeOver={takeOver}
              onAdminReply={(id, text) => void adminReply(id, text)}
              onResolve={resolve}
              onAsk={ask}
            />
          </div>
        </section>

        <XRay t={t} lang={state.lang} world={state.world} now={clock} onAsk={ask} />
        <Safeguards t={t} onAsk={ask} />
        <Real t={t} />
        <Faq t={t} />
      </main>

      <Footer t={t} />

      {caption && <CaptionBar t={t} caption={caption} onStop={stop} />}

      <div className="toasts" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={`toast is-${item.tone}`}>
            <span>{item.text}</span>
            {item.go && (
              <button type="button" onClick={() => jump(item.go!)}>
                {item.label ?? t.toastOpen}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
