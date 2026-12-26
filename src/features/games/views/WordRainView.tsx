"use client";

import { useEffect, useRef } from "react";
import type { GameEngine } from "../engine";
import { WORD_RAIN, type WordRainState } from "../models/wordRain";
import { CanvasStage, Hud, HudLives, HudStat, roundedRect, setLives, useStage, write, type Painter } from "./stage";

const PAD = 14;
const TOP = 34;
const POINTS_MS = 650;
const SHAKE_MS = 220;
const NUDGE_MS = 140;

interface Popup {
  text: string;
  word: string;
  x: number;
  y: number;
  at: number;
}

/** Draws Word Rain: the falling words, the line they must not reach, and brief effects. */
function createPainter(): Painter<WordRainState> {
  let popups: Popup[] = [];
  let lostAt = -Infinity;
  let wrongAt = -Infinity;
  const widths = new Map<string, number>();

  return {
    events(events, _state, now, look) {
      // With reduced motion nothing shakes, flashes or floats away.
      if (look.calm) return;
      for (const e of events) {
        if (e.type === "clear") popups.push({ text: `+${e.points}`, word: e.text, x: e.x, y: e.y, at: now });
        else if (e.type === "lost") lostAt = now;
        else if (e.type === "wrong") wrongAt = now;
      }
    },

    paint({ ctx, w, h, look }, state, { now }) {
      const size = Math.max(18, Math.min(26, w / 24));
      const font = `500 ${size}px ${look.font}`;
      const ground = h - 26;
      const width = (text: string): number => {
        const key = `${font}|${text}`;
        let m = widths.get(key);
        if (m === undefined) {
          const current = ctx.font;
          ctx.font = font;
          m = ctx.measureText(text).width;
          ctx.font = current;
          if (widths.size > 400) widths.clear();
          widths.set(key, m);
        }
        return m;
      };
      const left = (x: number, text: string): number => PAD + x * Math.max(0, w - 2 * PAD - width(text));
      const drop = (y: number): number => TOP + y * (ground - TOP);

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      const shake = now - lostAt;
      if (shake < SHAKE_MS) ctx.translate(Math.sin(shake * 0.09) * 4 * (1 - shake / SHAKE_MS), 0);

      // The line the words must not reach.
      ctx.strokeStyle = now - lostAt < 400 ? look.error : look.line;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(PAD, ground + 8);
      ctx.lineTo(w - PAD, ground + 8);
      ctx.stroke();

      ctx.font = font;
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      for (const word of state.words) {
        const locked = word.id === state.targetId;
        let x = left(word.x, word.text);
        const y = drop(word.y);
        if (locked) {
          const nudge = now - wrongAt;
          if (nudge < NUDGE_MS) x += Math.sin((nudge / NUDGE_MS) * Math.PI * 2) * 3;
          roundedRect(ctx, x - 8, y - size - 3, width(word.text) + 16, size + 14, 6);
          ctx.fillStyle = look.surface2;
          ctx.fill();
          ctx.strokeStyle = look.main;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        const done = word.text.slice(0, word.typed);
        if (done) {
          ctx.globalAlpha = 0.4;
          ctx.fillStyle = look.sub;
          ctx.fillText(done, x, y);
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = locked ? look.main : look.text;
        ctx.fillText(word.text.slice(word.typed), x + width(done), y);
      }

      // Points float up from where a word was cleared.
      popups = popups.filter((p) => now - p.at < POINTS_MS);
      ctx.font = `500 ${Math.round(size * 0.75)}px ${look.font}`;
      ctx.fillStyle = look.main;
      for (const p of popups) {
        const t = (now - p.at) / POINTS_MS;
        ctx.globalAlpha = 1 - t;
        ctx.fillText(p.text, left(p.x, p.word), drop(p.y) - 6 - t * 26);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    },
  };
}

/** Word Rain on screen: score, combo, wave and lives above the falling words. */
export function WordRainView({ engine }: { engine: GameEngine<WordRainState> }) {
  const canvasRef = useStage(engine, createPainter);
  const scoreRef = useRef<HTMLDivElement>(null);
  const comboRef = useRef<HTMLDivElement>(null);
  const waveRef = useRef<HTMLDivElement>(null);
  const livesRef = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      engine.onDraw((s) => {
        write(scoreRef.current, s.score.toLocaleString("en-US"));
        write(comboRef.current, `×${s.combo}`);
        write(waveRef.current, String(s.wave));
        setLives(livesRef.current, s.lives);
      }),
    [engine],
  );

  return (
    <>
      <Hud>
        <HudStat label="Score" valueRef={scoreRef} accent />
        <HudStat label="Combo" valueRef={comboRef} />
        <HudStat label="Wave" valueRef={waveRef} />
        <HudLives total={WORD_RAIN.lives} livesRef={livesRef} />
      </Hud>
      <CanvasStage canvasRef={canvasRef} />
    </>
  );
}
