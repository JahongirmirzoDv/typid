/**
 * JavaScript snippets for the code-typing course and practice mode.
 * Every snippet was written for Typid; none is copied from another source.
 */

/**
 * JavaScript snippets to type, ordered from the fewest symbols to the most.
 * Indented with 2 spaces. See `./index.ts` for the rules every snippet keeps.
 */
export const javascriptSnippets: readonly { title: string; code: string }[] = [
  {
    title: "Greet by name",
    code: `function greet(name) {
  const message = "Hello, " + name;
  return message;
}`,
  },
  {
    title: "Sum a list",
    code: `function sum(numbers) {
  let total = 0;
  for (const value of numbers) {
    total += value;
  }
  return total;
}`,
  },
  {
    title: "Switch on a status code",
    code: `function describe(status) {
  switch (status) {
    case 200:
      return "ok";
    case 404:
      return "not found";
    default:
      return "unknown";
  }
}`,
  },
  {
    title: "Find the largest value",
    code: `function largest(values) {
  let best = values[0];
  for (const value of values) {
    if (value > best) {
      best = value;
    }
  }
  return best;
}`,
  },
  {
    title: "Counter class",
    code: `class Counter {
  constructor(start = 0) {
    this.count = start;
  }
  increment() {
    this.count += 1;
    return this.count;
  }
}`,
  },
  {
    title: "Filter, map and sort",
    code: `const adults = people
  .filter((person) => person.age >= 18)
  .map((person) => person.name)
  .sort();`,
  },
  {
    title: "Count letters with a Map",
    code: `function countLetters(word) {
  const counts = new Map();
  for (const letter of word) {
    counts.set(letter, (counts.get(letter) ?? 0) + 1);
  }
  return counts;
}`,
  },
  {
    title: "Try and catch",
    code: `function parseSettings(text) {
  try {
    return JSON.parse(text);
  } catch (error) {
    console.warn("Bad settings:", error.message);
    return {};
  }
}`,
  },
  {
    title: "Save and load a draft",
    code: `function saveDraft(key, draft) {
  localStorage.setItem(key, JSON.stringify(draft));
}
function loadDraft(key) {
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
}`,
  },
  {
    title: "Count the words",
    code: `function countWords(text) {
  const trimmed = text.trim();
  if (trimmed === "") {
    return 0;
  }
  return trimmed.split(/\\s+/).length;
}`,
  },
  {
    title: "Wait for several requests",
    code: `async function loadDashboard() {
  const [user, orders, alerts] = await Promise.all([
    getUser(),
    getOrders(),
    getAlerts(),
  ]);
  return { user, orders, alerts };
}`,
  },
  {
    title: "Range generator",
    code: `function* range(start, end, step = 1) {
  for (let i = start; i < end; i += step) {
    yield i;
  }
}
const evens = [...range(0, 10, 2)];`,
  },
  {
    title: "Optional chaining",
    code: `function contactOf(user) {
  const city = user?.address?.city ?? "Unknown";
  const phone = user?.phones?.[0]?.trim() || null;
  return { city, phone };
}`,
  },
  {
    title: "Read lines from a file",
    code: `import { readFile } from "node:fs/promises";
export async function readLines(path) {
  const text = await readFile(path, "utf8");
  return text.split("\\n").filter((line) => line.length > 0);
}`,
  },
  {
    title: "Debounce a callback",
    code: `function debounce(callback, delay = 250) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => callback(...args), delay);
  };
}`,
  },
  {
    title: "Countdown timer",
    code: `let seconds = 10;
const timer = setInterval(() => {
  seconds -= 1;
  console.log(\`\${seconds}s left\`);
  if (seconds === 0) {
    clearInterval(timer);
  }
}, 1000);`,
  },
  {
    title: "Click handler",
    code: `const button = document.querySelector("#save");
button.addEventListener("click", (event) => {
  event.preventDefault();
  button.disabled = true;
  button.textContent = "Saving...";
});`,
  },
  {
    title: "Fetch with a status check",
    code: `async function loadUser(id) {
  const response = await fetch(\`/api/users/\${id}\`);
  if (!response.ok) {
    throw new Error(\`Request failed: \${response.status}\`);
  }
  return response.json();
}`,
  },
  {
    title: "Sort by score, then name",
    code: `const ranked = [...players].sort((a, b) => {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  return a.name.localeCompare(b.name);
});`,
  },
  {
    title: "Group items by key",
    code: `function groupBy(items, key) {
  return items.reduce((groups, item) => {
    const name = item[key];
    (groups[name] ??= []).push(item);
    return groups;
  }, {});
}`,
  },
  {
    title: "Destructuring with defaults",
    code: `function createUser({ name, role = "member", active = true }) {
  return { id: crypto.randomUUID(), name, role, active };
}
const { id, ...profile } = createUser({ name: "Mina" });
console.log(id, profile);`,
  },
  {
    title: "Loop over object entries",
    code: `const prices = { apple: 1.2, pear: 0.9, plum: 2.5 };
for (const [fruit, price] of Object.entries(prices)) {
  console.log(\`\${fruit}: $\${price.toFixed(2)}\`);
}
const total = Object.values(prices).reduce((a, b) => a + b, 0);`,
  },
  {
    title: "Validate a form",
    code: `const EMAIL = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
function validate(form) {
  const errors = {};
  if (!EMAIL.test(form.email)) {
    errors.email = "Enter a valid email";
  }
  if (form.password.length < 8) {
    errors.password = "Use 8 or more characters";
  }
  return errors;
}`,
  },
  {
    title: "List component",
    code: `function TodoList({ items, onToggle }) {
  return (
    <ul className="todos">
      {items.map((item) => (
        <li key={item.id} onClick={() => onToggle(item.id)}>
          {item.done ? "[x]" : "[ ]"} {item.title}
        </li>
      ))}
    </ul>
  );
}`,
  },
];
