"use client";

import { useEffect, useRef } from "react";
import type { GameEngine } from "../engine";
import { CLIMBER, type ClimberState } from "../models/climber";
import { CanvasStage, Hud, HudStat, roundedRect, useStage, write, type Painter } from "./stage";

/** Bricks in a row: one row is one checkpoint. */
const COLS = CLIMBER.checkpointEvery;
/** Room on the left for the height of each row. */
const GUTTER = 40;
const PAD = 10;
const SHAKE_MS = 200;
/** How far up the view the climber is kept, from the bottom. */
const CLIMBER_AT = 0.36;

/**
 * Draws Climber as a staircase of bricks. Each character is a brick a little
 * higher than the one before, ten to a row, so a row is exactly one
 * checkpoint and the lava's flat surface reaches the bricks in typing order.
 */
function createPainter(): Painter<ClimberState> {
  let camera: number | null = null;
  let fellAt = -Infinity;

  return {
    events(events, _state, now, look) {
      if (look.calm) return;
      for (const e of events) if (e.type === "fall" && e.from > e.to) fellAt = now;
    },

    paint({ ctx, w, h, look }, state, { now, dtMs }) {
      const cell = Math.max(22, Math.min(46, (w - GUTTER - PAD * 2) / COLS));
      const rowH = Math.round(cell * 1.3);
      const brickW = cell - 4;
      const brickH = rowH - 6;
      const left = Math.max(GUTTER, (w - cell * COLS + GUTTER) / 2);
      /** How high a character's brick starts above the foot of the wall, in pixels. */
      const rise = (i: number): number => (i / COLS) * rowH;

      const target = rise(state.pos) - h * CLIMBER_AT;
      // With reduced motion the view steps with the climber instead of gliding after them.
      camera = camera === null || look.calm ? target : camera + (target - camera) * (1 - Math.exp(-dtMs / 130));
      const cam = camera;
      const screenY = (height: number): number => h - (height - cam);

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      const shake = now - fellAt;
      if (shake < SHAKE_MS) ctx.translate(Math.sin(shake * 0.1) * 4 * (1 - shake / SHAKE_MS), 0);

      const first = Math.max(0, Math.floor(((cam - rowH) / rowH) * COLS));
      const last = Math.min(state.text.length - 1, Math.ceil(((cam + h + rowH) / rowH) * COLS));
      const fontSize = Math.round(cell * 0.52);
      ctx.textBaseline = "middle";

      for (let i = first; i <= last; i++) {
        const col = i % COLS;
        const x = left + col * cell + 2;
        const bottom = screenY(rise(i));
        const top = bottom - brickH;
        const ch = state.text[i];
        const here = i === state.pos;

        roundedRect(ctx, x, top, brickW, brickH, 5);
        if (here) {
          ctx.fillStyle = look.main;
          ctx.fill();
        } else if (i > state.pos) {
          ctx.fillStyle = look.surface2;
          ctx.fill();
        } else {
          ctx.strokeStyle = look.line;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        const ink = here ? look.onMain : i > state.pos ? look.text : look.sub;
        const cx = x + brickW / 2;
        const cy = top + brickH / 2;
        if (ch === " ") {
          // A space is drawn as the mark printers use for it: a low open box.
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cx - 6, cy + 2);
          ctx.lineTo(cx - 6, cy + 6);
          ctx.lineTo(cx + 6, cy + 6);
          ctx.lineTo(cx + 6, cy + 2);
          ctx.stroke();
        } else {
          ctx.font = `500 ${fontSize}px ${look.font}`;
          ctx.textAlign = "center";
          ctx.fillStyle = ink;
          ctx.fillText(ch, cx, cy + 1);
        }

        // Every row starts at a checkpoint: its height stands beside it.
        if (col === 0) {
          ctx.font = `400 ${Math.max(10, Math.round(cell * 0.28))}px ${look.font}`;
          ctx.textAlign = "right";
          ctx.fillStyle = i <= state.peak && i > 0 ? look.main : look.sub;
          ctx.fillText(String(i), left - 8, cy + 1);
        }
      }

      // The lava: a flat surface that covers everything below it.
      const surface = screenY(rise(state.lava));
      if (surface < h + 8) {
        ctx.beginPath();
        if (look.calm) {
          ctx.moveTo(0, surface);
          ctx.lineTo(w, surface);
        } else {
          for (let x = 0; x <= w + 12; x += 12) {
            const y = surface + Math.sin(x / 34 + now / 520) * 2.5;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
        }
        ctx.strokeStyle = look.error;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineTo(w, h + 8);
        ctx.lineTo(0, h + 8);
        ctx.closePath();
        ctx.globalAlpha = state.status === "over" ? 0.5 : 0.3;
        ctx.fillStyle = look.error;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    },
  };
}

/** Climber on screen: height, the gap to the lava and mistakes above the wall. */
export function ClimberView({ engine }: { engine: GameEngine<ClimberState> }) {
  const canvasRef = useStage(engine, createPainter);
  const heightRef = useRef<HTMLDivElement>(null);
  const gapRef = useRef<HTMLDivElement>(null);
  const slipsRef = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      engine.onDraw((s) => {
        write(heightRef.current, String(s.peak));
        write(gapRef.current, `${Math.max(0, Math.floor(s.pos - s.lava))} below`);
        write(slipsRef.current, String(s.mistakes));
      }),
    [engine],
  );

  return (
    <>
      <Hud>
        <HudStat label="Height" valueRef={heightRef} accent />
        <HudStat label="Lava" valueRef={gapRef} />
        <HudStat label="Slips" valueRef={slipsRef} />
      </Hud>
      <CanvasStage canvasRef={canvasRef} />
    </>
  );
}
