/**
 * Go snippets for the code-typing course and practice mode.
 * Every snippet was written for Typid; none is copied from another source.
 */

/**
 * Go snippets to type, ordered from the fewest symbols to the most.
 * Indented with 4 spaces, which stand in for gofmt's tabs. See `./index.ts`
 * for the rules every snippet keeps.
 */
export const goSnippets: readonly { title: string; code: string }[] = [
  {
    title: "Struct with a method",
    code: `type Circle struct {
    Radius float64
}
func (c Circle) Area() float64 {
    return math.Pi * c.Radius * c.Radius
}`,
  },
  {
    title: "Sum a slice",
    code: `func sum(numbers []int) int {
    total := 0
    for _, n := range numbers {
        total += n
    }
    return total
}`,
  },
  {
    title: "Hello program",
    code: `package main
import "fmt"
func main() {
    name := "gopher"
    fmt.Println("Hello,", name)
}`,
  },
  {
    title: "Switch without a value",
    code: `func grade(score int) string {
    switch {
    case score >= 90:
        return "A"
    case score >= 75:
        return "B"
    default:
        return "C"
    }
}`,
  },
  {
    title: "Custom error type",
    code: `type NotFoundError struct {
    Kind string
    Name string
}
func (e *NotFoundError) Error() string {
    return fmt.Sprintf("%s %q not found", e.Kind, e.Name)
}`,
  },
  {
    title: "Return an error",
    code: `func divide(a, b float64) (float64, error) {
    if b == 0 {
        return 0, errors.New("division by zero")
    }
    return a / b, nil
}`,
  },
  {
    title: "Counter with a mutex",
    code: `type Counter struct {
    lock sync.Mutex
    hits map[string]int
}
func (c *Counter) Add(key string) {
    c.lock.Lock()
    defer c.lock.Unlock()
    c.hits[key]++
}`,
  },
  {
    title: "Select with a timeout",
    code: `func waitFor(done <-chan struct{}, limit time.Duration) error {
    select {
    case <-done:
        return nil
    case <-time.After(limit):
        return errors.New("timed out")
    }
}`,
  },
  {
    title: "Count words in a map",
    code: `func countWords(text string) map[string]int {
    counts := make(map[string]int)
    for _, word := range strings.Fields(text) {
        counts[strings.ToLower(word)]++
    }
    return counts
}`,
  },
  {
    title: "JSON struct tags",
    code: `type User struct {
    Name string \`json:"name"\`
    Mail string \`json:"mail"\`
}
func encode(u User) (string, error) {
    data, err := json.Marshal(u)
    return string(data), err
}`,
  },
  {
    title: "Interface",
    code: `type Store interface {
    Get(key string) (string, bool)
    Set(key, value string)
}
func remember(s Store, key, fallback string) string {
    if value, ok := s.Get(key); ok {
        return value
    }
    s.Set(key, fallback)
    return fallback
}`,
  },
  {
    title: "Constants with iota",
    code: `type Level int
const (
    Debug Level = iota
    Info
    Warn
    Error
)
func (l Level) String() string {
    return [...]string{"debug", "info", "warn", "error"}[l]
}`,
  },
  {
    title: "Build a string of initials",
    code: `func initials(name string) string {
    var b strings.Builder
    for _, word := range strings.Fields(name) {
        first, _ := utf8.DecodeRuneInString(word)
        b.WriteRune(unicode.ToUpper(first))
    }
    return b.String()
}`,
  },
  {
    title: "Wrap an error",
    code: `func readConfig(path string) ([]byte, error) {
    data, err := os.ReadFile(path)
    if err != nil {
        return nil, fmt.Errorf("read config %s: %w", path, err)
    }
    return data, nil
}`,
  },
  {
    title: "Goroutines and a wait group",
    code: `func warmCache(keys []string, load func(string)) {
    var wg sync.WaitGroup
    for _, key := range keys {
        wg.Add(1)
        go func() {
            defer wg.Done()
            load(key)
        }()
    }
    wg.Wait()
}`,
  },
  {
    title: "Filter a slice",
    code: `func evens(numbers []int) []int {
    result := make([]int, 0, len(numbers))
    for _, n := range numbers {
        if n%2 == 0 {
            result = append(result, n)
        }
    }
    return result
}`,
  },
  {
    title: "Generic map function",
    code: `func Map[T, U any](items []T, convert func(T) U) []U {
    result := make([]U, 0, len(items))
    for _, item := range items {
        result = append(result, convert(item))
    }
    return result
}`,
  },
  {
    title: "Buffered channel",
    code: `func countdown(from int) <-chan int {
    out := make(chan int, from)
    for n := from; n > 0; n-- {
        out <- n
    }
    close(out)
    return out
}
func main() {
    for n := range countdown(3) {
        fmt.Println(n)
    }
}`,
  },
  {
    title: "Count lines in a file",
    code: `func countLines(path string) (int, error) {
    file, err := os.Open(path)
    if err != nil {
        return 0, err
    }
    defer file.Close()
    lines := 0
    scanner := bufio.NewScanner(file)
    for scanner.Scan() {
        lines++
    }
    return lines, scanner.Err()
}`,
  },
  {
    title: "Sort by two fields",
    code: `func sortByAge(people []Person) {
    sort.Slice(people, func(i, j int) bool {
        if people[i].Age != people[j].Age {
            return people[i].Age < people[j].Age
        }
        return people[i].Name < people[j].Name
    })
}`,
  },
  {
    title: "Query with a deadline",
    code: `func lookup(ctx context.Context, db *sql.DB, id int) (string, error) {
    ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
    defer cancel()
    var name string
    query := "SELECT name FROM users WHERE id = $1"
    err := db.QueryRowContext(ctx, query, id).Scan(&name)
    return name, err
}`,
  },
  {
    title: "Start a web server",
    code: `func main() {
    port := flag.Int("port", 8080, "port to listen on")
    flag.Parse()
    addr := fmt.Sprintf(":%d", *port)
    log.Printf("listening on %s", addr)
    log.Fatal(http.ListenAndServe(addr, nil))
}`,
  },
  {
    title: "HTTP handler",
    code: `func healthHandler(w http.ResponseWriter, r *http.Request) {
    if r.Method != http.MethodGet {
        http.Error(w, "use GET", http.StatusMethodNotAllowed)
        return
    }
    w.Header().Set("Content-Type", "application/json")
    fmt.Fprintln(w, \`{"status":"ok"}\`)
}`,
  },
  {
    title: "Table test",
    code: `func TestAbs(t *testing.T) {
    cases := []struct{ in, want int }{
        {5, 5},
        {-3, 3},
        {0, 0},
    }
    for _, c := range cases {
        if got := Abs(c.in); got != c.want {
            t.Errorf("Abs(%d) = %d, want %d", c.in, got, c.want)
        }
    }
}`,
  },
];
