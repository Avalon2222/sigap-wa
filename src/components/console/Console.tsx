"use client";

import type { ReactNode } from "react";
import { products } from "@/data/catalog";
import { wibClock } from "@/lib/engine";
import { IconBolt, IconBox, IconHome, IconInbox, IconLayers, IconSliders, Mark } from "../icons";
import { Home } from "./Home";
import { Inbox } from "./Inbox";
import { Orders } from "./Orders";
import { Rules } from "./Rules";
import type { ConsoleProps, ConsoleTab } from "./shared";
import { Stock } from "./Stock";

export function Console(props: ConsoleProps) {
  const { t, lang, convs, world, tab, setTab, brain, now, spot } = props;
  // Pressing the tab you are on goes back to its list, as phone apps do.
  const pick = (id: ConsoleTab) => {
    if (id === tab && id === "orders") props.onOrder(null);
    if (id === tab && id === "inbox") props.onThreadClose();
    setTab(id);
  };
  const flagged = convs.filter((conv) => conv.flag).length;
  const todo = world.orders.filter((order) => order.status === "paid" || order.status === "packed").length;
  const lowStock = products.reduce((sum, product) => sum + product.variants.filter((v) => (world.stock[product.id]?.[v.name] ?? 0) <= 3).length, 0);
  const tabs: { id: ConsoleTab; label: string; icon: ReactNode; badge?: number; tone?: string }[] = [
    { id: "home", label: t.navHome, icon: <IconHome size={19} /> },
    { id: "inbox", label: t.navInbox, icon: <IconInbox size={19} />, badge: flagged, tone: "warn" },
    { id: "orders", label: t.navOrders, icon: <IconBox size={19} />, badge: todo },
    { id: "stock", label: t.navStock, icon: <IconLayers size={19} />, badge: lowStock, tone: "soft" },
    { id: "rules", label: t.navRules, icon: <IconSliders size={19} /> },
  ];

  return (
    <section className="console" aria-label={t.consoleTitle}>
      <header className="console-bar">
        <span className="console-dots" aria-hidden>
          <i />
          <i />
          <i />
        </span>
        <span className="console-title">
          <b>{t.consoleStore}</b>
          <span>{t.consoleTitle}</span>
        </span>
        <span className={`console-brain is-${brain}`}>
          <IconBolt size={11} /> {brain === "ai" ? t.brainAi : brain === "quick" ? t.brainQuick : t.brainUnknown}
        </span>
        <time className="console-clock">{wibClock(now, lang)} WIB</time>
      </header>
      <div className="console-main">
        <nav className="console-rail" aria-label={t.consoleTitle}>
          <span className="console-mark" aria-hidden>
            <Mark size={30} />
          </span>
          {tabs.map((item) => (
            <button key={item.id} type="button" aria-current={tab === item.id ? "page" : undefined} className={tab === item.id ? "is-on" : ""} data-spot={spot === `tab:${item.id}` ? "true" : undefined} onClick={() => pick(item.id)}>
              <span className="console-rail-icon">
                {item.icon}
                {item.badge ? <em className={item.tone ? `is-${item.tone}` : ""}>{item.badge}</em> : null}
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="console-panel" data-tab={tab}>
          {tab === "home" && <Home {...props} />}
          {tab === "inbox" && <Inbox {...props} />}
          {tab === "orders" && <Orders {...props} />}
          {tab === "stock" && <Stock {...props} />}
          {tab === "rules" && <Rules {...props} />}
        </div>
      </div>
    </section>
  );
}
