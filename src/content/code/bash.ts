/**
 * Bash snippets for the code-typing course and practice mode.
 * Every snippet was written for Typid; none is copied from another source.
 */

/**
 * Bash snippets to type, ordered from the fewest symbols to the most.
 * Indented with 2 spaces. See `./index.ts` for the rules every snippet keeps.
 */
export const bashSnippets: readonly { title: string; code: string }[] = [
  {
    title: "Loop over files",
    code: `for file in *.txt; do
  echo "Reading $file"
  wc -l "$file"
done`,
  },
  {
    title: "Check for a file",
    code: `if [ -f "notes.txt" ]; then
  echo "Found the notes"
else
  echo "No notes yet"
  touch notes.txt
fi`,
  },
  {
    title: "Pipeline",
    code: `cut -d ' ' -f 1 access.log |
  sort |
  uniq -c |
  sort -rn |
  head -n 5`,
  },
  {
    title: "Variables and echo",
    code: `#!/usr/bin/env bash
name="world"
greeting="Hello, $name"
echo "$greeting"`,
  },
  {
    title: "Check for required tools",
    code: `for tool in git curl jq; do
  if ! command -v "$tool" > /dev/null 2>&1; then
    echo "Missing required tool: $tool" >&2
    exit 1
  fi
done`,
  },
  {
    title: "Read a file line by line",
    code: `count=0
while IFS= read -r line; do
  count=$((count + 1))
  echo "$count: $line"
done < names.txt`,
  },
  {
    title: "Here document",
    code: `cat > config.ini <<EOF
[server]
host = \${HOST:-localhost}
port = \${PORT:-8080}
EOF
echo "Wrote config.ini"`,
  },
  {
    title: "Check the arguments",
    code: `if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <directory>" >&2
  exit 1
fi
cd "$1" || exit 1
ls -la`,
  },
  {
    title: "Function with local variables",
    code: `backup() {
  local source="$1"
  local target="$source.bak"
  cp "$source" "$target"
  echo "Saved $target"
}
backup config.yml`,
  },
  {
    title: "Case statement",
    code: `case "$1" in
  start)
    echo "Starting server"
    ;;
  stop)
    echo "Stopping server"
    ;;
  *)
    echo "Usage: $0 {start|stop}" >&2
    exit 1
    ;;
esac`,
  },
  {
    title: "Ask for input",
    code: `read -r -p "Project name: " project
if [[ -z "$project" ]]; then
  echo "A name is required" >&2
  exit 1
fi
mkdir -p "$project"/{src,tests,docs}
echo "Created $project"`,
  },
  {
    title: "Strict mode and constants",
    code: `#!/usr/bin/env bash
set -euo pipefail
readonly LOG_DIR="/var/log/myapp"
readonly KEEP_DAYS=14
find "$LOG_DIR" -name "*.log" -mtime +"$KEEP_DAYS" -delete
echo "Old logs removed"`,
  },
  {
    title: "Parse options",
    code: `verbose=0
output="out.txt"
while getopts "vo:" option; do
  case "$option" in
    v) verbose=1 ;;
    o) output="$OPTARG" ;;
    *) exit 2 ;;
  esac
done
shift $((OPTIND - 1))`,
  },
  {
    title: "Command substitution",
    code: `today=$(date +%Y-%m-%d)
branch=$(git rev-parse --abbrev-ref HEAD)
archive="backup-$branch-$today.tar.gz"
tar -czf "$archive" src docs
echo "Created $archive"`,
  },
  {
    title: "Rename files",
    code: `for image in photos/*.jpeg; do
  [ -e "$image" ] || continue
  mv -- "$image" "\${image%.jpeg}.jpg"
done
find photos -name "*.jpg" -print0 | xargs -0 ls -lh`,
  },
  {
    title: "Wait for a server",
    code: `attempt=1
until curl -fs "http://localhost:3000/health" > /dev/null; do
  if ((attempt >= 5)); then
    echo "Server did not start" >&2
    exit 1
  fi
  sleep $((attempt * 2))
  attempt=$((attempt + 1))
done`,
  },
  {
    title: "Logging function",
    code: `log() {
  printf '%s [%s] %s\\n' "$(date +%H:%M:%S)" "$1" "$2"
}
log INFO "Deploy started"
if ! npm run build; then
  log ERROR "Build failed"
  exit 1
fi
log INFO "Deploy finished"`,
  },
  {
    title: "Arrays",
    code: `fruits=("apple" "banana" "cherry")
fruits+=("mango")
for fruit in "\${fruits[@]}"; do
  echo "I like $fruit"
done
echo "Total: \${#fruits[@]}"`,
  },
  {
    title: "Arithmetic loop",
    code: `total=0
for ((i = 1; i <= 100; i++)); do
  if ((i % 3 == 0 || i % 5 == 0)); then
    total=$((total + i))
  fi
done
echo "Sum: $total"`,
  },
  {
    title: "Associative array",
    code: `declare -A ports=([web]=80 [db]=5432 [cache]=6379)
for service in "\${!ports[@]}"; do
  printf "%-6s %s\\n" "$service" "\${ports[$service]}"
done`,
  },
  {
    title: "Clean up with trap",
    code: `url="https://example.com/items.json"
workdir=$(mktemp -d)
cleanup() {
  rm -rf "$workdir"
}
trap cleanup EXIT
curl -fsSL "$url" -o "$workdir/data.json"
jq '.items | length' "$workdir/data.json"`,
  },
  {
    title: "Disk space alert",
    code: `usage=$(df -P / | awk 'NR == 2 { print $5 }' | tr -d '%')
if [ "$usage" -gt 90 ]; then
  echo "Disk is \${usage}% full" | mail -s "Disk alert" ops@example.com
elif [ "$usage" -gt 75 ]; then
  echo "Disk is getting full: \${usage}%"
fi`,
  },
  {
    title: "Match a pattern",
    code: `email="$1"
pattern='^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[a-z]{2,}$'
if [[ "$email" =~ $pattern ]]; then
  echo "Looks valid"
else
  echo "Not an email address" >&2
fi`,
  },
  {
    title: "Parameter expansion",
    code: `path="/home/sam/photos/beach.jpeg"
file="\${path##*/}"
name="\${file%.*}"
extension="\${file##*.}"
echo "$name has type $extension"
echo "\${name^^}" "\${path/photos/pictures}"`,
  },
];
