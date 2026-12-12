"use client";

import { useEffect, useRef, useState } from "react";
import { MediaThumb } from "./MediaThumb";
import {
  addDays,
  addMonths,
  dayKey,
  formatDayHeading,
  formatMonth,
  formatStamp,
  formatTime,
  formatYear,
  monthGrid,
  parseDayKey,
  sameDay,
  shiftTime,
  weekDays,
} from "@/lib/dates";
import { platformById } from "@/lib/platforms";
import type { PostDTO } from "@/lib/types";
import { api, useStudio } from "./studio-context";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

function postsOn(posts: PostDTO[], day: Date) {
  const key = dayKey(day);
  return posts.filter((post) => dayKey(new Date(post.scheduledAt)) === key);
}

export function Calendar({ posts }: { posts: PostDTO[] }) {
  const { openSchedule, reload, toast } = useStudio();
  const [cursor, setCursor] = useState(() => new Date());
  const [view, setView] = useState<"month" | "week">("month");
  const [drag, setDrag] = useState<{ post: PostDTO; x: number; y: number; over: string | null } | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const dragCancelled = useRef(false);
  const suppressClick = useRef(false);

  // Escape while dragging cancels the move.
  useEffect(() => {
    if (!drag) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        dragCancelled.current = true;
        setDrag(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drag]);
  const [dayList, setDayList] = useState<{ key: string; label: string; posts: PostDTO[] } | null>(null);

  function dayAt(x: number, y: number) {
    const stack = document.elementsFromPoint(x, y);
    // Prefer the day cell actually under the pointer. A busy day's thumbnails can
    // spill into the cell below, and those spilled thumbnails belong to the day above.
    for (const element of stack) {
      if (element instanceof HTMLElement && element.dataset.day) return element.dataset.day;
    }
    for (const element of stack) {
      const day = element.closest("[data-day]");
      if (!(day instanceof HTMLElement) || !day.dataset.day) continue;
      const rect = day.getBoundingClientRect();
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return day.dataset.day;
    }
    return null;
  }

  async function drop(post: PostDTO, x: number, y: number) {
    const key = dayAt(x, y);
    const cancelled = dragCancelled.current;
    dragCancelled.current = false;
    setDrag(null);
    if (cancelled || !key || key === dayKey(new Date(post.scheduledAt))) return;
    if (post.status !== "scheduled") {
      toast("Only scheduled posts can be moved. Published posts stay where they are.");
      return;
    }
    // Keep the same time of day on the new day.
    const scheduledAt = shiftTime(parseDayKey(key), post.scheduledAt);
    if (new Date(scheduledAt).getTime() <= Date.now() + 30_000) {
      toast("That time has already passed, so the post stayed where it was.");
      return;
    }
    setMovingId(post.id);
    try {
      await api("/api/posts/" + post.id, {
        method: "PATCH",
        body: JSON.stringify({ scheduledAt, reschedule: true }),
      });
      await reload();
      toast("Moved to " + formatStamp(scheduledAt) + ". Same time of day.");
    } catch (reason) {
      toast(reason instanceof Error ? reason.message : "Could not move that post.");
    } finally {
      setMovingId(null);
    }
  }

  const days = view === "month" ? monthGrid(cursor) : weekDays(cursor);

  return (
    <section className="card calendar-panel" data-testid="calendar">
      <div className="cal-head">
        <button className="icon-btn" type="button" aria-label="Previous" onClick={() => setCursor((value) => (view === "month" ? addMonths(value, -1) : addDays(value, -7)))}>
          ‹
        </button>
        <button className="icon-btn" type="button" aria-label="Next" onClick={() => setCursor((value) => (view === "month" ? addMonths(value, 1) : addDays(value, 7)))}>
          ›
        </button>
        <h2 className="cal-title">
          {formatMonth(cursor)} <span>{formatYear(cursor)}</span>
        </h2>
        <button className="text-btn" type="button" onClick={() => setCursor(new Date())}>
          Today
        </button>
        <div className="seg" role="group" aria-label="Calendar view">
          {(["week", "month"] as const).map((item) => (
            <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)}>
              {item === "week" ? "Week" : "Month"}
            </button>
          ))}
        </div>
      </div>
      <p className="cal-hint">Drag a scheduled post to another day to move it. It keeps the same time of day.</p>
      {view === "month" ? (
        <>
          <div className="dow">
            {WEEKDAYS.map((label, index) => (
              <span key={label + "-" + index}>{label}</span>
            ))}
          </div>
          <div className="month">
            {days.map((day) => {
              const items = postsOn(posts, day);
              const visible = items.slice(0, 3);
              const key = dayKey(day);
              return (
                <div
                  key={key}
                  className={
                    "day" +
                    (sameDay(day, new Date()) ? " is-today" : "") +
                    (day.getMonth() !== cursor.getMonth() ? " is-out" : "") +
                    (drag?.over === key ? " is-over" : "")
                  }
                  data-day={key}
                >
                  <span className="day-num">{day.getDate()}</span>
                  <div className="chips">
                    {visible.map((post) => (
                      <Thumb
                        key={post.id}
                        post={post}
                        onOpen={() => openSchedule(post.assetId, post.id)}
                        onDrag={(x, y) => setDrag({ post, x, y, over: dayAt(x, y) })}
                        onDrop={(x, y) => drop(post, x, y)}
                        suppressClick={suppressClick}
                        moving={movingId === post.id}
                        dragging={drag?.post.id === post.id}
                      />
                    ))}
                    {items.length > visible.length ? (
                      <button
                        type="button"
                        className="more"
                        data-testid="day-more"
                        aria-label={"Show all " + items.length + " posts on " + formatDayHeading(day)}
                        onClick={(event) => {
                          event.stopPropagation();
                          setDayList({ key, label: formatDayHeading(day), posts: items });
                        }}
                      >
                        +{items.length - visible.length}
                        {items.slice(visible.length).some((post) => post.status === "published") ? (
                          <PublishedTick post={items.slice(visible.length).find((post) => post.status === "published")!} />
                        ) : null}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="week">
          {days.map((day) => {
            const items = postsOn(posts, day);
            const key = dayKey(day);
            return (
              <div
                key={key}
                className={
                  "week-col" +
                  (sameDay(day, new Date()) ? " is-today" : "") +
                  (drag?.over === key ? " is-over" : "")
                }
                data-day={key}
              >
                <header>
                  <span>{formatDayHeading(day)}</span>
                </header>
                {items.map((post) => (
                  <WeekCard
                    key={post.id}
                    post={post}
                    onOpen={() => openSchedule(post.assetId, post.id)}
                    onDrag={(x, y) => setDrag({ post, x, y, over: dayAt(x, y) })}
                    onDrop={(x, y) => drop(post, x, y)}
                    suppressClick={suppressClick}
                    moving={movingId === post.id}
                    dragging={drag?.post.id === post.id}
                  />
                ))}
              </div>
            );
          })}
        </div>
      )}
      {dayList ? (
        <div
          className="sheet-backdrop day-list-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDayList(null);
          }}
        >
          <div className="sheet day-list-sheet" role="dialog" aria-modal="true" aria-labelledby="day-list-title" data-testid="day-list">
            <div className="sheet-top">
              <h2 id="day-list-title">{dayList.label}</h2>
              <button className="text-btn" type="button" onClick={() => setDayList(null)}>
                Close
              </button>
            </div>
            <p className="lede" style={{ marginBottom: 8 }}>
              {dayList.posts.length} post{dayList.posts.length === 1 ? "" : "s"} this day
            </p>
            <ul className="day-list">
              {dayList.posts.map((post) => (
                <li key={post.id}>
                  <button
                    type="button"
                    className={"day-list-item " + post.status}
                    onClick={() => {
                      setDayList(null);
                      openSchedule(post.assetId, post.id);
                    }}
                  >
                    <span className="day-list-thumb">
                      <MediaThumb asset={post.asset} />
                      <PublishedTick post={post} />
                    </span>
                    <span className="day-list-meta">
                      <strong>{formatTime(post.scheduledAt)} · {statusLabel(post.status)}</strong>
                      <em>{post.caption}</em>
                      <span className="dots">
                        {post.targets.map((target) => (
                          <i key={target.platform} style={{ background: platformById(target.platform).swatch }} title={platformById(target.platform).label} />
                        ))}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      {drag ? (
        <div className="ghost" style={{ left: drag.x, top: drag.y }}>
          <MediaThumb asset={drag.post.asset} />
        </div>
      ) : null}
    </section>
  );
}

function useDrag(
  post: PostDTO,
  onOpen: () => void,
  onDrag: (x: number, y: number) => void,
  onDrop: (x: number, y: number) => void,
  suppressClick: React.MutableRefObject<boolean>,
) {
  const origin = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  return {
    onPointerDown(event: React.PointerEvent<HTMLElement>) {
      suppressClick.current = false;
      // Touch screens scroll and tap instead; the post sheet is the way to change time there.
      if (event.pointerType === "touch" || post.status !== "scheduled" || event.button !== 0) return;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Capture is optional.
      }
      origin.current = { x: event.clientX, y: event.clientY, moved: false };
    },
    onPointerMove(event: React.PointerEvent<HTMLElement>) {
      if (!origin.current) return;
      const distance = Math.hypot(event.clientX - origin.current.x, event.clientY - origin.current.y);
      if (!origin.current.moved && distance < 8) return;
      origin.current.moved = true;
      onDrag(event.clientX, event.clientY);
    },
    onPointerUp(event: React.PointerEvent<HTMLElement>) {
      const moved = origin.current?.moved;
      origin.current = null;
      if (moved) {
        suppressClick.current = true;
        onDrop(event.clientX, event.clientY);
      } else onOpen();
    },
    onPointerCancel() {
      if (origin.current?.moved) onDrop(-1, -1);
      origin.current = null;
    },
    onClick(event: React.MouseEvent<HTMLElement>) {
      // Keyboard (Enter/Space) gives a click with detail 0. Mouse clicks are handled on pointer up.
      if (suppressClick.current) {
        suppressClick.current = false;
        return;
      }
      if (event.detail === 0) onOpen();
    },
  };
}

function PlatformDots({ post }: { post: PostDTO }) {
  if (!post.targets.length) return null;
  return (
    <span className="chip-platforms" aria-hidden="true">
      {post.targets.slice(0, 3).map((target) => (
        <i key={target.platform} style={{ background: platformById(target.platform).swatch }} title={platformById(target.platform).label} />
      ))}
    </span>
  );
}

/** Small green tick on calendar entries that were published successfully. */
function PublishedTick({ post }: { post: PostDTO }) {
  if (post.status !== "published") return null;
  return (
    <span className="chip-tick" aria-hidden="true" title="Published">
      <svg viewBox="0 0 12 12" width="10" height="10">
        <path d="M2.4 6.3 4.9 8.7 9.6 3.5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function statusLabel(status: PostDTO["status"]) {
  if (status === "published") return "Published";
  if (status === "failed") return "Failed";
  if (status === "publishing") return "Publishing";
  return "Scheduled";
}

function Thumb({
  post,
  onOpen,
  onDrag,
  onDrop,
  suppressClick,
  moving,
  dragging,
}: {
  post: PostDTO;
  onOpen: () => void;
  onDrag: (x: number, y: number) => void;
  onDrop: (x: number, y: number) => void;
  suppressClick: React.MutableRefObject<boolean>;
  moving: boolean;
  dragging: boolean;
}) {
  const drag = useDrag(post, onOpen, onDrag, onDrop, suppressClick);
  return (
    <button
      type="button"
      className={"chip " + post.status + (moving ? " is-moving" : "") + (dragging ? " is-dragging" : "")}
      title={formatTime(post.scheduledAt) + " · " + post.caption}
      aria-label={statusLabel(post.status) + " post, " + formatTime(post.scheduledAt)}
      {...drag}
    >
      <MediaThumb asset={post.asset} />
      <PublishedTick post={post} />
      <PlatformDots post={post} />
    </button>
  );
}

function WeekCard({
  post,
  onOpen,
  onDrag,
  onDrop,
  suppressClick,
  moving,
  dragging,
}: {
  post: PostDTO;
  onOpen: () => void;
  onDrag: (x: number, y: number) => void;
  onDrop: (x: number, y: number) => void;
  suppressClick: React.MutableRefObject<boolean>;
  moving: boolean;
  dragging: boolean;
}) {
  const drag = useDrag(post, onOpen, onDrag, onDrop, suppressClick);
  return (
    <button
      type="button"
      className={"week-card chip " + post.status + (moving ? " is-moving" : "") + (dragging ? " is-dragging" : "")}
      style={{ width: "100%", height: "auto", boxShadow: undefined }}
      aria-label={statusLabel(post.status) + " post, " + formatTime(post.scheduledAt)}
      {...drag}
    >
      <MediaThumb asset={post.asset} />
      <PublishedTick post={post} />
      <div>
        <strong>{formatTime(post.scheduledAt)}</strong>
        <p>{post.caption}</p>
        <span className="dots">
          {post.targets.map((target) => (
            <i key={target.platform} style={{ background: platformById(target.platform).swatch }} title={platformById(target.platform).label} />
          ))}
        </span>
      </div>
    </button>
  );
}
