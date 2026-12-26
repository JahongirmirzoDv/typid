/**
 * Python snippets for the code-typing course and practice mode.
 * Every snippet was written for Typid; none is copied from another source.
 */

/**
 * Python snippets to type, ordered from the fewest symbols to the most.
 * Indented with 4 spaces. See `./index.ts` for the rules every snippet keeps.
 */
export const pythonSnippets: readonly { title: string; code: string }[] = [
  {
    title: "Average of a list",
    code: `def average(numbers):
    if not numbers:
        return 0
    total = sum(numbers)
    return total / len(numbers)`,
  },
  {
    title: "Greeting function",
    code: `def greet(name):
    message = "Hello, " + name
    print(message)
    return message`,
  },
  {
    title: "Countdown with while",
    code: `count = 10
while count > 0:
    print(count)
    count -= 1
print("Liftoff")`,
  },
  {
    title: "Run tasks together",
    code: `async def fetch_all(urls):
    async with aiohttp.ClientSession() as session:
        tasks = [fetch(session, url) for url in urls]
        return await asyncio.gather(*tasks)`,
  },
  {
    title: "Handle a bad number",
    code: `def to_int(text, default=0):
    try:
        return int(text)
    except ValueError:
        print(f"Not a number: {text!r}")
        return default`,
  },
  {
    title: "Generator function",
    code: `def running_total(amounts):
    total = 0
    for amount in amounts:
        total += amount
        yield total
balances = list(running_total([120, -45, 300]))
print(balances)`,
  },
  {
    title: "Data class",
    code: `@dataclass
class Book:
    title: str
    author: str
    pages: int = 0
    tags: list[str] = field(default_factory=list)
    def is_long(self) -> bool:
        return self.pages > 400`,
  },
  {
    title: "Loop with conditions",
    code: `for hour in range(6, 24, 3):
    if hour < 12:
        period = "morning"
    elif hour < 18:
        period = "afternoon"
    else:
        period = "evening"
    print(hour, period)`,
  },
  {
    title: "Count words in a dictionary",
    code: `def count_words(text):
    counts = {}
    for word in text.lower().split():
        counts[word] = counts.get(word, 0) + 1
    return counts`,
  },
  {
    title: "Type hints",
    code: `def find_user(users: dict[int, str], user_id: int) -> str | None:
    name = users.get(user_id)
    if name is None:
        return None
    return name.title()`,
  },
  {
    title: "Comprehensions",
    code: `numbers = [4, 9, 16, 25, 36]
evens = [n for n in numbers if n % 2 == 0]
squares = {n: n ** 2 for n in numbers}
total = sum(n for n in numbers if n > 10)`,
  },
  {
    title: "Timer context manager",
    code: `@contextmanager
def timer(label):
    start = time.perf_counter()
    try:
        yield
    finally:
        elapsed = time.perf_counter() - start
        print(f"{label}: {elapsed:.3f}s")`,
  },
  {
    title: "Read lines from a file",
    code: `def read_lines(path):
    lines = []
    with open(path, encoding="utf-8") as handle:
        for line in handle:
            if line.strip():
                lines.append(line.rstrip("\\n"))
    return lines`,
  },
  {
    title: "Bank account class",
    code: `class Account:
    def __init__(self, owner, balance=0):
        self.owner = owner
        self.balance = balance
    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("Amount must be positive")
        self.balance += amount
        return self.balance`,
  },
  {
    title: "Load settings from JSON",
    code: `def load_config(path, defaults=None):
    with open(path, encoding="utf-8") as handle:
        config = json.load(handle)
    for key, value in (defaults or {}).items():
        config.setdefault(key, value)
    return config`,
  },
  {
    title: "Set arithmetic",
    code: `required = {"name", "email", "password"}
provided = set(form.keys())
missing = required - provided
extra = provided - required
if missing:
    raise KeyError(f"Missing fields: {sorted(missing)}")`,
  },
  {
    title: "Retry decorator",
    code: `def retry(times=3):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for attempt in range(times):
                try:
                    return func(*args, **kwargs)
                except ConnectionError:
                    if attempt == times - 1:
                        raise
        return wrapper
    return decorator`,
  },
  {
    title: "Match a command",
    code: `def handle(command):
    match command.split():
        case ["go", direction]:
            return f"Moving {direction}"
        case ["take", *items]:
            return f"Taking {', '.join(items)}"
        case _:
            return "Unknown command"`,
  },
  {
    title: "Custom exception",
    code: `class InsufficientFunds(Exception):
    def __init__(self, needed, available):
        super().__init__(f"Need {needed}, have {available}")
        self.shortfall = needed - available
def withdraw(balance, amount):
    if amount > balance:
        raise InsufficientFunds(amount, balance)
    return balance - amount`,
  },
  {
    title: "Find large files",
    code: `def find_large_files(root, limit=1_000_000):
    results = []
    for path in Path(root).rglob("*.log"):
        size = path.stat().st_size
        if size > limit:
            results.append((path.name, size))
    return sorted(results, key=lambda item: -item[1])`,
  },
  {
    title: "Sort with a key",
    code: `people = [("Maya", 31), ("Omar", 24), ("Ines", 45)]
by_age = sorted(people, key=lambda person: person[1])
oldest_first = sorted(people, key=lambda p: p[1], reverse=True)
names = [name for name, _ in by_age]`,
  },
  {
    title: "Enumerate and zip",
    code: `names = ["Ada", "Grace", "Linus"]
scores = [92, 88, 79]
for rank, (name, score) in enumerate(zip(names, scores), start=1):
    print(f"{rank}. {name}: {score}")
best = max(zip(scores, names))[1]`,
  },
  {
    title: "Slices and formatting",
    code: `title = "the quick brown fox"
words = title.split()
initials = "".join(word[0].upper() for word in words)
shout = title.upper()[:9] + "..."
print(f"{initials:>6} | {shout:<12} | {len(words)} words")`,
  },
  {
    title: "Command line arguments",
    code: `def main():
    parser = argparse.ArgumentParser(description="Count lines")
    parser.add_argument("paths", nargs="+")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()
    for path in args.paths:
        print(path, count_lines(path))
if __name__ == "__main__":
    main()`,
  },
];
