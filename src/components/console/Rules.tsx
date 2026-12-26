"use client";

import { IconBolt } from "../icons";
import type { ConsoleProps } from "./shared";

function Rule({ label, sub, on, onChange, test, testLabel, onAsk }: { label: string; sub: string; on: boolean; onChange: (on: boolean) => void; test: string; testLabel: string; onAsk: (text: string) => void }) {
  return (
    <div className="rule">
      <label className="toggle">
        <span>
          <b>{label}</b>
          <small>{sub}</small>
        </span>
        <input type="checkbox" role="switch" checked={on} onChange={(event) => onChange(event.target.checked)} />
        <i aria-hidden />
      </label>
      <button type="button" className="rule-test" onClick={() => onAsk(test)}>
        {testLabel}: <q>{test}</q>
      </button>
    </div>
  );
}

export function Rules({ t, world, brain, onSetting, onAsk }: ConsoleProps) {
  return (
    <div className="rules">
      <p className="hint">{t.rulesHint}</p>
      <Rule label={t.setCod} sub={t.setCodSub} on={world.settings.cod} onChange={(on) => onSetting("cod", on)} test={t.testCod} testLabel={t.testInChat} onAsk={onAsk} />
      <Rule label={t.setFree} sub={t.setFreeSub} on={world.settings.freeShipping} onChange={(on) => onSetting("freeShipping", on)} test={t.testFree} testLabel={t.testInChat} onAsk={onAsk} />
      <Rule label={t.setReseller} sub={t.setResellerSub} on={world.settings.reseller} onChange={(on) => onSetting("reseller", on)} test={t.testReseller} testLabel={t.testInChat} onAsk={onAsk} />
      <div className="rule-block">
        <b>{t.fixedRules}</b>
        <ul>
          {t.fixedRulesList.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <button type="button" className="rule-test" onClick={() => onAsk(t.testHandoff)}>
          {t.testInChat}: <q>{t.testHandoff}</q>
        </button>
      </div>
      <div className="rule-block">
        <b>{t.engine}</b>
        <p className={`engine is-${brain}`}>
          <IconBolt size={12} /> {brain === "ai" ? t.engineAi : brain === "quick" ? t.engineQuick : t.engineUnknown}
        </p>
      </div>
      <div className="rule-block">
        <b>{t.channel}</b>
        <p>{t.channelText}</p>
      </div>
    </div>
  );
}
