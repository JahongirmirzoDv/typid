"use client";

import { Heart } from "lucide-react";
import { useEffect, useRef, type ReactNode, type Ref, type RefObject } from "react";
import type { BaseState, Frame, GameEngine } from "../engine";
import { useVisibleHeight } from "../hooks";
import { readLook, watchLook, type Look } from "../look";

/** A canvas ready to draw on: sizes are in CSS pixels, whatever the screen's pixel density. */
export interface Surface {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  look: Look;
}

/**
 * Draws one game. A painter keeps its own short-lived effects (a "+30" that
 * floats away, a shake) but never changes the game: it only draws the model.
 */
export interface Painter<S extends BaseState> {
  paint(surface: Surface, state: S, frame: Frame): void;
  /** Hears what a step or key press reported, to start an effect. */
  events?(events: S["events"], state: S, now: number, look: Look): void;
}

/**
 * Wires a canvas to the engine: keeps it sharp at any size, repaints on every
 * frame, and again when the canvas is resized or the theme changes. `make`
 * must be a stable function (declared outside the component).
 */
export function useStage<S extends BaseState>(engine: GameEngine<S>, make: () => Painter<S>): RefObject<HTMLCanvasElement | null> {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const painter = make();
    const surface: Surface = { ctx, w: 0, h: 0, look: readLook(canvas) };

    const fit = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      surface.w = rect.width;
      surface.h = rect.height;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      engine.redraw();
    };

    const stopDraw = engine.onDraw((state, frame) => {
      if (surface.w > 0 && surface.h > 0) painter.paint(surface, state, frame);
    });
    const stopEvents = engine.onEvents((events, state, now) => painter.events?.(events, state, now, surface.look));
    const stopLook = watchLook(() => {
      surface.look = readLook(canvas);
      engine.redraw();
    });
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    fit();

    return () => {
      observer.disconnect();
      stopLook();
      stopEvents();
      stopDraw();
    };
  }, [engine, make]);

  return ref;
}

/** Room the numbers above the game need, kept free when a phone keyboard squeezes the page. */
const HUD_ROOM_PX = 96;

/** The box a game is drawn in. With a phone's keyboard open it shrinks to what is still visible. */
export function CanvasStage({ canvasRef, children }: { canvasRef: Ref<HTMLCanvasElement>; children?: ReactNode }) {
  const visible = useVisibleHeight();
  const squeezed = visible === null ? undefined : { height: Math.max(200, Math.min(520, visible - HUD_ROOM_PX)), minHeight: 0 };
  return (
    <div style={squeezed} className="relative h-[min(60svh,520px)] min-h-80 overflow-hidden rounded-theme bg-surface">
      {/* The canvas carries the typing font so the painter can read it. */}
      <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full font-mono" />
      {children}
    </div>
  );
}

/** The row of numbers above a game. */
export function Hud({ children }: { children: ReactNode }) {
  return <div className="mb-3 flex min-h-12 flex-wrap items-end gap-x-8 gap-y-2">{children}</div>;
}

/** One number of the row. Its value is written straight to the element while playing. */
export function HudStat({ label, valueRef, accent = false }: { label: string; valueRef: Ref<HTMLDivElement>; accent?: boolean }) {
  return (
    <div>
      <div className="text-xs text-sub">{label}</div>
      <div ref={valueRef} className={`font-mono text-xl tabular-nums leading-tight ${accent ? "text-main" : "text-text"}`}>
        0
      </div>
    </div>
  );
}

/** Lives as a row of hearts. `setLives` fills in how many are left. */
export function HudLives({ total, livesRef }: { total: number; livesRef: Ref<HTMLDivElement> }) {
  return (
    <div className="ml-auto">
      <div className="text-xs text-sub">Lives</div>
      <div ref={livesRef} role="img" aria-label={`${total} of ${total} lives left`} className="flex h-7 items-center gap-1 text-error">
        {Array.from({ length: total }, (_, i) => (
          <Heart key={i} aria-hidden size={18} fill="currentColor" className="data-[lost=true]:text-line" />
        ))}
      </div>
    </div>
  );
}

/** Writes a value into a HUD element, touching the page only when it changed. */
export function write(el: HTMLElement | null, text: string): void {
  if (el && el.textContent !== text) el.textContent = text;
}

/** Shows how many lives are left on a `HudLives` row. */
export function setLives(el: HTMLElement | null, left: number): void {
  if (!el) return;
  const total = el.children.length;
  const label = `${left} of ${total} lives left`;
  if (el.getAttribute("aria-label") === label) return;
  el.setAttribute("aria-label", label);
  for (let i = 0; i < total; i++) (el.children[i] as HTMLElement | SVGElement).dataset.lost = i < left ? "false" : "true";
}

/** A rounded rectangle path, for browsers with and without `roundRect`. */
export function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}
