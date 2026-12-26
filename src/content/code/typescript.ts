/**
 * TypeScript snippets for the code-typing course and practice mode.
 * Every snippet was written for Typid; none is copied from another source.
 */

/**
 * TypeScript snippets to type, ordered from the fewest symbols to the most.
 * Indented with 2 spaces. See `./index.ts` for the rules every snippet keeps.
 */
export const typescriptSnippets: readonly { title: string; code: string }[] = [
  {
    title: "Interface",
    code: `interface User {
  id: number;
  name: string;
  email: string;
  nickname?: string;
  isAdmin: boolean;
}`,
  },
  {
    title: "Typed function",
    code: `function area(width: number, height: number): number {
  return width * height;
}
const floor = area(4, 3);
console.log(floor);`,
  },
  {
    title: "Enum of levels",
    code: `enum Level {
  Debug = 10,
  Info = 20,
  Warn = 30,
  Error = 40,
}
function shouldLog(level: Level, minimum = Level.Info): boolean {
  return level >= minimum;
}`,
  },
  {
    title: "Union of strings",
    code: `type Status = "idle" | "loading" | "done" | "failed";
function isBusy(status: Status): boolean {
  return status === "loading";
}`,
  },
  {
    title: "Constant object as a type",
    code: `const Direction = {
  Up: "up",
  Down: "down",
  Left: "left",
  Right: "right",
} as const;
type Direction = (typeof Direction)[keyof typeof Direction];`,
  },
  {
    title: "Utility types",
    code: `interface Task {
  id: string;
  title: string;
  done: boolean;
}
type NewTask = Omit<Task, "id">;
type TaskPatch = Partial<Pick<Task, "title" | "done">>;`,
  },
  {
    title: "Optional parameter",
    code: `function formatName(first: string, last?: string | null): string {
  const family = last?.trim() ?? "";
  return family ? \`\${first} \${family}\` : first;
}`,
  },
  {
    title: "Checked route table",
    code: `const routes = {
  home: "/",
  lesson: "/learn/:unit",
  stats: "/stats",
} satisfies Record<string, \`/\${string}\`>;
type RouteName = keyof typeof routes;`,
  },
  {
    title: "Type guard",
    code: `function isString(value: unknown): value is string {
  return typeof value === "string";
}
function lengths(values: unknown[]): number[] {
  return values.filter(isString).map((text) => text.length);
}`,
  },
  {
    title: "Record lookup",
    code: `type Theme = "light" | "dark";
const background: Record<Theme, string> = {
  light: "#ffffff",
  dark: "#111827",
};
function colorFor(theme: Theme): string {
  return background[theme];
}`,
  },
  {
    title: "Class that implements an interface",
    code: `interface Logger {
  log(message: string): void;
}
class ConsoleLogger implements Logger {
  constructor(private readonly prefix: string) {}
  log(message: string): void {
    console.log(\`[\${this.prefix}] \${message}\`);
  }
}`,
  },
  {
    title: "Mapped type",
    code: `type Flags<T> = {
  [K in keyof T as \`has\${Capitalize<string & K>}\`]: boolean;
};
type Features = Flags<{ search: unknown; export: unknown }>;
const features: Features = { hasSearch: true, hasExport: false };`,
  },
  {
    title: "Generic function",
    code: `function first<T>(items: readonly T[]): T | undefined {
  return items[0];
}
const winner = first(["gold", "silver", "bronze"]);
console.log(winner?.toUpperCase());`,
  },
  {
    title: "Typed event listener",
    code: `const input = document.querySelector<HTMLInputElement>("#search");
input?.addEventListener("input", (event: Event) => {
  const target = event.target as HTMLInputElement;
  console.log(target.value.trim().toLowerCase());
});`,
  },
  {
    title: "Component with props",
    code: `interface BadgeProps {
  label: string;
  count?: number;
}
export function Badge({ label, count = 0 }: BadgeProps) {
  return (
    <span className="badge">
      {label} {count > 0 && <strong>{count}</strong>}
    </span>
  );
}`,
  },
  {
    title: "Generic stack class",
    code: `class Stack<T> {
  private items: T[] = [];
  push(item: T): void {
    this.items.push(item);
  }
  pop(): T | undefined {
    return this.items.pop();
  }
  get size(): number {
    return this.items.length;
  }
}`,
  },
  {
    title: "Typed fetch",
    code: `interface Post {
  id: number;
  title: string;
}
async function fetchPosts(url: string): Promise<Post[]> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(\`HTTP \${response.status}\`);
  }
  return (await response.json()) as Post[];
}`,
  },
  {
    title: "Totals by region",
    code: `interface Sale {
  region: string;
  amount: number;
}
function totals(sales: Sale[]): Record<string, number> {
  const result: Record<string, number> = {};
  for (const { region, amount } of sales) {
    result[region] = (result[region] ?? 0) + amount;
  }
  return result;
}`,
  },
  {
    title: "Named tuple",
    code: `type Point = readonly [x: number, y: number];
function distance([x1, y1]: Point, [x2, y2]: Point): number {
  return Math.hypot(x2 - x1, y2 - y1);
}
const origin: Point = [0, 0];
console.log(distance(origin, [3, 4]));`,
  },
  {
    title: "Tagged union",
    code: `type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "rect"; width: number; height: number };
function area(shape: Shape): number {
  switch (shape.kind) {
    case "circle":
      return Math.PI * shape.radius ** 2;
    case "rect":
      return shape.width * shape.height;
  }
}`,
  },
  {
    title: "Cache with a Map",
    code: `const cache = new Map<string, Promise<string>>();
function loadText(url: string): Promise<string> {
  let pending = cache.get(url);
  if (!pending) {
    pending = fetch(url).then((response) => response.text());
    cache.set(url, pending);
  }
  return pending;
}`,
  },
  {
    title: "Exhaustive switch",
    code: `type SocketEvent = { type: "open" } | { type: "close"; code: number };
function describe(event: SocketEvent): string {
  switch (event.type) {
    case "open":
      return "opened";
    case "close":
      return \`closed with \${event.code}\`;
    default: {
      const unreachable: never = event;
      return unreachable;
    }
  }
}`,
  },
  {
    title: "Pick a property",
    code: `function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {
  return items.map((item) => item[key]);
}
const people = [{ name: "Ada" }, { name: "Lin" }];
const names = pluck(people, "name");`,
  },
  {
    title: "Result type",
    code: `type Result<T, E = Error> =
  | { ok: true; value: T }
  | { ok: false; error: E };
function parseAge(text: string): Result<number, string> {
  const age = Number(text);
  if (!Number.isInteger(age) || age < 0) {
    return { ok: false, error: \`Invalid age: \${text}\` };
  }
  return { ok: true, value: age };
}`,
  },
];
