/**
 * Code to type: original snippets in ten languages for the code course and the
 * code practice mode, plus two short lists for the "operators and naming
 * styles" unit.
 *
 * Every snippet keeps these rules (checked in `code.test.ts`), so it can be
 * turned into typing tokens one line at a time:
 * - 4 to 14 lines of at most 72 characters, printable ASCII only;
 * - no tabs, no trailing spaces and no blank lines;
 * - indentation is spaces only and the first line starts at the left edge:
 *   2 spaces a level for JavaScript, TypeScript, HTML, CSS, SQL and Bash,
 *   4 for Python, Go, Rust and C (in Go they stand in for gofmt's tabs);
 * - after the indentation, words are separated by single spaces, so
 *   `line.trim().split(" ")` never yields an empty word.
 *
 * Within a language the snippets run from easier to harder: the number of
 * symbol characters (anything that is not a letter, digit or space) never
 * goes down from one snippet to the next.
 */
import { bashSnippets } from "./bash";
import { cSnippets } from "./c";
import { cssSnippets } from "./css";
import { goSnippets } from "./go";
import { htmlSnippets } from "./html";
import { javascriptSnippets } from "./javascript";
import { pythonSnippets } from "./python";
import { rustSnippets } from "./rust";
import { sqlSnippets } from "./sql";
import { typescriptSnippets } from "./typescript";

/** One piece of code to type: a short label and the code, lines joined with "\n". */
export interface CodeSnippet {
  title: string;
  code: string;
}

/** The id of a language that has snippets. */
export type CodeLanguage =
  | "javascript"
  | "typescript"
  | "python"
  | "html"
  | "css"
  | "sql"
  | "go"
  | "rust"
  | "c"
  | "bash";

/** Every language id, in the order a language picker should list them. */
export const CODE_LANGUAGES: readonly CodeLanguage[] = [
  "javascript",
  "typescript",
  "python",
  "html",
  "css",
  "sql",
  "go",
  "rust",
  "c",
  "bash",
];

/** Each language's display name and its snippets, easiest first. */
export const CODE: Record<CodeLanguage, { name: string; snippets: readonly CodeSnippet[] }> = {
  javascript: { name: "JavaScript", snippets: javascriptSnippets },
  typescript: { name: "TypeScript", snippets: typescriptSnippets },
  python: { name: "Python", snippets: pythonSnippets },
  html: { name: "HTML", snippets: htmlSnippets },
  css: { name: "CSS", snippets: cssSnippets },
  sql: { name: "SQL", snippets: sqlSnippets },
  go: { name: "Go", snippets: goSnippets },
  rust: { name: "Rust", snippets: rustSnippets },
  c: { name: "C", snippets: cSnippets },
  bash: { name: "Bash", snippets: bashSnippets },
};

/**
 * Short groups of operators and punctuation that programmers type all day, for
 * symbol drills. Each is 1 to 8 characters with no letters or digits. Four of
 * them hold single spaces (the block comment, the HTML comment, the template
 * braces and the arrow function), so split on " " if a drill needs whole words.
 */
export const OPERATORS: readonly string[] = [
  // Comparing
  "==",
  "!=",
  "===",
  "!==",
  "<=",
  ">=",
  // Logic and missing values
  "&&",
  "||",
  "!!",
  "??",
  "?.",
  "?:",
  // Arithmetic and assignment
  "++",
  "--",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "**",
  "<<",
  ">>",
  "??=",
  // Arrows, paths and ranges
  "=>",
  "->",
  "<-",
  "::",
  ":=",
  "..",
  "...",
  "|>",
  // Brackets
  "()",
  "[]",
  "{}",
  "<>",
  "();",
  "({})",
  "() => {}",
  "};",
  "});",
  // Markup and templates
  "</>",
  "/>",
  "<!-- -->",
  "{{ }}",
  // Comments
  "//",
  "/* */",
  "/**",
  "#!",
  // Shell
  "$()",
  "${}",
  "$?",
  "=~",
  "./",
  "../",
  // Quotes, slices and attributes
  '""',
  "''",
  "``",
  "[:]",
  "{:?}",
  "#[]",
];

/**
 * Identifiers for naming-style drills, twelve in each style and in this order:
 * camelCase, PascalCase, snake_case, SCREAMING_SNAKE_CASE, kebab-case.
 */
export const NAMING: readonly string[] = [
  // camelCase
  "userName",
  "isValid",
  "itemCount",
  "getUserById",
  "handleClick",
  "maxRetries",
  "parseJson",
  "firstName",
  "totalPrice",
  "onSubmit",
  "fetchData",
  "isLoading",
  // PascalCase
  "UserProfile",
  "HttpClient",
  "OrderItem",
  "AppRouter",
  "DataTable",
  "EventEmitter",
  "LoginForm",
  "ShoppingCart",
  "TypingTest",
  "ErrorBoundary",
  "FileReader",
  "PaymentMethod",
  // snake_case
  "user_name",
  "is_valid",
  "item_count",
  "get_user_by_id",
  "max_retries",
  "parse_json",
  "first_name",
  "total_price",
  "created_at",
  "read_file",
  "word_list",
  "start_time",
  // SCREAMING_SNAKE_CASE
  "MAX_RETRIES",
  "API_KEY",
  "DEFAULT_TIMEOUT",
  "BASE_URL",
  "PAGE_SIZE",
  "LOG_LEVEL",
  "CACHE_TTL",
  "HTTP_PORT",
  "MIN_PASSWORD_LENGTH",
  "DEBUG_MODE",
  "BUFFER_SIZE",
  "SECONDS_PER_DAY",
  // kebab-case
  "user-name",
  "main-content",
  "nav-link",
  "font-size",
  "background-color",
  "data-id",
  "btn-primary",
  "page-header",
  "line-height",
  "dark-mode",
  "max-width",
  "card-title",
];
