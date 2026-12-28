import { Check, Minus } from "lucide-react";
import type { VimDaily } from "../notes";
import { dayWords, weeksUntil } from "./days";

const WEEKS = 5;
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The last weeks of the Edit of the day. A day without one is just an empty day. */
export function Calendar({ today, days }: { today: string; days: VimDaily }) {
  return (
    <table className="self-start border-separate border-spacing-1.5 text-center">
      <caption className="mb-2 text-left text-sm text-sub">Your last five weeks, with the keys you needed</caption>
      <thead>
        <tr>
          {DAY_NAMES.map((name) => (
            <th key={name} scope="col" className="text-xs font-normal text-sub">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeksUntil(today, WEEKS).map((week) => (
          <tr key={week[0]}>
            {week.map((day) => {
              const one = days[day];
              const words = `${dayWords(day)}: ${one ? (one.reached ? `done in ${one.keys} keys` : "tried") : day > today ? "still to come" : "no edit"}`;
              const look = one?.reached ? "bg-main/20 text-text" : one ? "border border-line text-sub" : day > today ? "opacity-40 border border-dashed border-line" : "bg-surface";
              return (
                <td key={day} title={words} className={`size-10 rounded-md p-0 ${look} ${day === today ? "outline-2 outline-offset-1 outline-main" : ""}`}>
                  <span className="sr-only">{words}</span>
                  <span aria-hidden className="flex flex-col items-center justify-center font-mono text-xs leading-tight">
                    {one ? one.reached ? <Check className="size-3.5 text-main" /> : <Minus className="size-3.5" /> : null}
                    {one?.reached && one.keys}
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
