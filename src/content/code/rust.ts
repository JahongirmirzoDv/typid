/**
 * Rust snippets for the code-typing course and practice mode.
 * Every snippet was written for Typid; none is copied from another source.
 */

/**
 * Rust snippets to type, ordered from the fewest symbols to the most.
 * Indented with 4 spaces. See `./index.ts` for the rules every snippet keeps.
 */
export const rustSnippets: readonly { title: string; code: string }[] = [
  {
    title: "Sum a slice",
    code: `fn sum(numbers: &[i32]) -> i32 {
    let mut total = 0;
    for n in numbers {
        total += n;
    }
    total
}`,
  },
  {
    title: "Struct with a method",
    code: `struct Timer {
    started: f64,
    stopped: f64,
}
impl Timer {
    fn elapsed(&self) -> f64 {
        self.stopped - self.started
    }
}`,
  },
  {
    title: "Variables and printing",
    code: `fn main() {
    let name = "world";
    let count = 3;
    println!("Hello, {name}! You have {count} new messages.");
}`,
  },
  {
    title: "Function with a return value",
    code: `fn square(n: i32) -> i32 {
    n * n
}
fn main() {
    println!("{}", square(12));
}`,
  },
  {
    title: "Loop with while let",
    code: `fn drain(stack: &mut Vec<u32>) -> u32 {
    let mut total = 0;
    while let Some(top) = stack.pop() {
        if top == 0 {
            break;
        }
        total += top;
    }
    total
}`,
  },
  {
    title: "Trait and implementation",
    code: `trait Describe {
    fn describe(&self) -> String;
}
struct Dog {
    name: String,
}
impl Describe for Dog {
    fn describe(&self) -> String {
        format!("{} is a good dog", self.name)
    }
}`,
  },
  {
    title: "Custom iterator",
    code: `struct Countdown(u32);
impl Iterator for Countdown {
    type Item = u32;
    fn next(&mut self) -> Option<u32> {
        if self.0 == 0 {
            return None;
        }
        self.0 -= 1;
        Some(self.0 + 1)
    }
}`,
  },
  {
    title: "Generic function",
    code: `fn max_of<T: PartialOrd + Copy>(items: &[T]) -> Option<T> {
    let mut best = *items.first()?;
    for &item in items {
        if item > best {
            best = item;
        }
    }
    Some(best)
}`,
  },
  {
    title: "Trait objects",
    code: `trait Shape {
    fn area(&self) -> f64;
}
fn total_area(shapes: &[Box<dyn Shape>]) -> f64 {
    shapes.iter().map(|shape| shape.area()).sum()
}`,
  },
  {
    title: "Struct with a lifetime",
    code: `struct Parser<'a> {
    input: &'a str,
    position: usize,
}
impl<'a> Parser<'a> {
    fn rest(&self) -> &'a str {
        &self.input[self.position..]
    }
}`,
  },
  {
    title: "Error enum",
    code: `#[derive(Debug)]
enum ConfigError {
    Io(io::Error),
    Invalid { key: String, value: String },
}
impl From<io::Error> for ConfigError {
    fn from(error: io::Error) -> Self {
        ConfigError::Io(error)
    }
}`,
  },
  {
    title: "Errors with the question mark",
    code: `fn read_number(path: &str) -> Result<i64, Box<dyn Error>> {
    let text = fs::read_to_string(path)?;
    let number = text.trim().parse::<i64>()?;
    Ok(number)
}`,
  },
  {
    title: "Unit test module",
    code: `#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn adds_two_numbers() {
        assert_eq!(add(2, 3), 5);
        assert_ne!(add(2, 2), 5);
    }
}`,
  },
  {
    title: "Count words in a hash map",
    code: `fn count_words(text: &str) -> HashMap<String, usize> {
    let mut counts = HashMap::new();
    for word in text.split_whitespace() {
        *counts.entry(word.to_lowercase()).or_insert(0) += 1;
    }
    counts
}`,
  },
  {
    title: "Capitalize a word",
    code: `fn capitalize(word: &str) -> String {
    let mut chars = word.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => String::new(),
    }
}`,
  },
  {
    title: "Enum and match",
    code: `enum Direction {
    North,
    South,
    East,
    West,
}
fn turn_back(direction: Direction) -> Direction {
    match direction {
        Direction::North => Direction::South,
        Direction::South => Direction::North,
        Direction::East => Direction::West,
        Direction::West => Direction::East,
    }
}`,
  },
  {
    title: "Command line argument",
    code: `fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let Some(path) = args.first() else {
        eprintln!("usage: wc <file>");
        process::exit(2);
    };
    println!("counting words in {path}");
}`,
  },
  {
    title: "Shared cache behind a mutex",
    code: `struct Cache {
    entries: Mutex<HashMap<String, String>>,
}
impl Cache {
    fn get(&self, key: &str, make: impl FnOnce() -> String) -> String {
        let mut entries = self.entries.lock().unwrap();
        entries.entry(key.to_string()).or_insert_with(make).clone()
    }
}`,
  },
  {
    title: "Optional value",
    code: `fn first_token(text: &str) -> Option<&str> {
    text.split_whitespace().next()
}
fn main() {
    match first_token("hello there") {
        Some(token) => println!("First token: {token}"),
        None => println!("Nothing to read"),
    }
}`,
  },
  {
    title: "Longest line from input",
    code: `fn main() -> io::Result<()> {
    let mut longest = String::new();
    for line in io::stdin().lines() {
        let line = line?;
        if line.len() > longest.len() {
            longest = line;
        }
    }
    println!("{longest}");
    Ok(())
}`,
  },
  {
    title: "Match with guards",
    code: `fn classify(point: (i32, i32)) -> &'static str {
    match point {
        (0, 0) => "origin",
        (x, 0) if x > 0 => "positive x axis",
        (_, 0) => "negative x axis",
        (0, _) => "y axis",
        _ => "somewhere else",
    }
}`,
  },
  {
    title: "Derive and Display",
    code: `#[derive(Debug, Clone, PartialEq)]
struct Point {
    x: f64,
    y: f64,
}
impl fmt::Display for Point {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "({:.1}, {:.1})", self.x, self.y)
    }
}`,
  },
  {
    title: "Threads and a channel",
    code: `fn main() {
    let (sender, receiver) = mpsc::channel();
    for id in 0..4 {
        let sender = sender.clone();
        thread::spawn(move || {
            sender.send(id * id).unwrap();
        });
    }
    drop(sender);
    let total: i32 = receiver.iter().sum();
    println!("sum of squares = {total}");
}`,
  },
  {
    title: "Iterator adapters",
    code: `fn main() {
    let numbers = vec![3, 8, 15, 22, 42];
    let doubled: Vec<i32> = numbers.iter().map(|n| n * 2).collect();
    let evens = numbers.iter().filter(|&&n| n % 2 == 0).count();
    println!("doubled: {doubled:?}, evens: {evens}");
}`,
  },
  {
    title: "Sort with a closure",
    code: `fn main() {
    let mut players = vec![("Kai", 72), ("Noor", 95), ("Ravi", 88)];
    players.sort_by_key(|player| Reverse(player.1));
    let names: Vec<_> = players.iter().map(|p| p.0).collect();
    println!("{}", names.join(", "));
}`,
  },
];
