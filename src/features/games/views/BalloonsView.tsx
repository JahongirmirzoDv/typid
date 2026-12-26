"use client";

import { useEffect, useRef } from "react";
import { FINGER_TOKEN, fingerFor } from "@/content/keyboard";
import { getLayout } from "@/content/layouts";
import { getSettings } from "@/store/settings";
import type { GameEngine } from "../engine";
import type { Look } from "../look";
import { BALLOONS, type BalloonsState } from "../models/balloons";
import { CanvasStage, Hud, HudLives, HudStat, setLives, useStage, write, type Painter } from "./stage";

const PAD = 10;
const POP_MS = 320;
const SWAY_PX = 7;

interface Pop {
  x: number;
  y: number;
  text: string;
  color: string;
  at: number;
}

/** The colour of the finger that types a character, so a balloon hints at which finger to use. */
function fingerColor(ch: string, look: Look): string {
  const finger = fingerFor(getLayout(getSettings().layout), ch);
  return (finger && look.fingers[FINGER_TOKEN[finger]]) || look.main;
}

/** Draws Balloon Pop: balloons rising with their strings, and a ring where one was popped. */
function createPainter(): Painter<BalloonsState> {
  let pops: Pop[] = [];

  return {
    events(events, _state, now, look) {
      if (look.calm) return;
      for (const e of events) {
        if (e.type === "pop") pops.push({ x: e.x, y: e.y, text: `+${e.points}`, color: fingerColor(e.ch, look), at: now });
      }
    },

    paint({ ctx, w, h, look }, state, { now }) {
      const r = Math.max(19, Math.min(28, w / 15));
      const centerX = (x: number): number => PAD + r + x * Math.max(0, w - 2 * (PAD + r));
      // 0 is just below the bottom edge, 1 just above the top: a balloon is gone when it has fully left.
      const centerY = (y: number): number => h + r - y * (h + 2 * r);

      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `600 ${Math.round(r * 0.95)}px ${look.font}`;

      for (const b of state.balloons) {
        const sway = look.calm ? 0 : Math.sin(now / 900 + b.id * 1.7) * SWAY_PX;
        const x = centerX(b.x) + sway;
        const y = centerY(b.y);
        const color = fingerColor(b.ch, look);

        // The string.
        ctx.strokeStyle = look.line;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y + r);
        ctx.quadraticCurveTo(x - sway * 0.6, y + r + 14, x, y + r + 26);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = look.surface2;
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = look.text;
        ctx.fillText(b.ch, x, y + 1);
      }

      // A ring opens where a balloon was popped, with the points beside it.
      pops = pops.filter((p) => now - p.at < POP_MS);
      for (const p of pops) {
        const t = (now - p.at) / POP_MS;
        const x = centerX(p.x);
        const y = centerY(p.y);
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, r * (1 + t * 0.7), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = look.main;
        ctx.font = `500 ${Math.round(r * 0.7)}px ${look.font}`;
        ctx.fillText(p.text, x, y - t * 14);
      }
      ctx.globalAlpha = 1;
    },
  };
}

/** Balloon Pop on screen: score, streak and lives above the balloons. */
export function BalloonsView({ engine }: { engine: GameEngine<BalloonsState> }) {
  const canvasRef = useStage(engine, createPainter);
  const scoreRef = useRef<HTMLDivElement>(null);
  const streakRef = useRef<HTMLDivElement>(null);
  const livesRef = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      engine.onDraw((s) => {
        write(scoreRef.current, s.score.toLocaleString("en-US"));
        write(streakRef.current, String(s.streak));
        setLives(livesRef.current, s.lives);
      }),
    [engine],
  );

  return (
    <>
      <Hud>
        <HudStat label="Score" valueRef={scoreRef} accent />
        <HudStat label="Streak" valueRef={streakRef} />
        <HudLives total={BALLOONS.lives} livesRef={livesRef} />
      </Hud>
      <CanvasStage canvasRef={canvasRef} />
    </>
  );
}
