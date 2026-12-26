"use client";

import type { Copy } from "@/lib/i18n";
import type { Chapter, ChapterId } from "@/lib/tour";
import { IconCheck, IconPlay, IconStop } from "./icons";

export type Caption = { chapter: ChapterId; index: number; title: string; text: string; step: number; steps: number };

export function TourRail({ t, chapters, done, active, locked, onPlay }: { t: Copy; chapters: Chapter[]; done: ChapterId[]; active: ChapterId | null; locked: boolean; onPlay: (id: ChapterId) => void }) {
  return (
    <div className="tour">
      <div className="tour-head">
        <b>{t.tourTitle}</b>
        <span>{t.tourHint}</span>
      </div>
      <ol>
        {chapters.map((chapter, index) => {
          const isDone = done.includes(chapter.id);
          const isActive = active === chapter.id;
          return (
            <li key={chapter.id}>
              <button type="button" className={`tour-step${isActive ? " is-active" : ""}${isDone ? " is-done" : ""}`} disabled={locked} onClick={() => onPlay(chapter.id)} aria-label={`${t.tourPlayOne}: ${chapter.title}`}>
                <span className="tour-n">
                  {String(index + 1).padStart(2, "0")}
                  <i aria-hidden>{isActive ? <span className="eq" /> : isDone ? <IconCheck size={11} /> : <IconPlay size={9} />}</i>
                </span>
                <b>{chapter.title}</b>
                <small>{chapter.hint}</small>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function CaptionBar({ t, caption, onStop }: { t: Copy; caption: Caption; onStop: () => void }) {
  return (
    <div className="caption" role="status" aria-live="polite">
      <div className="caption-meta">
        <b>
          {t.chapter} {caption.index + 1}/5
        </b>
        <span>{caption.title}</span>
      </div>
      <p key={caption.step}>{caption.text}</p>
      <button type="button" className="caption-stop" onClick={onStop}>
        <IconStop size={12} /> {t.stop}
      </button>
      <span className="caption-bar" aria-hidden>
        <i style={{ width: `${(caption.step / caption.steps) * 100}%` }} />
      </span>
    </div>
  );
}
