#!/usr/bin/env bash
# No sentence typed in a screen: words come from src/copy (CLAUDE.md, UX.md 6).
#
# WHY A GUARD
# The rule existed for months and half the app ignored it (review 2026-11-18,
# 2.4: 29 of 59 screens imported nothing from the copy deck). A rule that
# depends on a reviewer's memory has a half-life, which is why the reading
# level is a test (copy.test.ts). This is the same idea for WHERE words live.
#
# WHAT IT REPORTS
# In src/pages, src/features and src/components (tests excluded), anything of
# three or more words that is typed rather than read from a deck:
#   - JSX text: between tags on one line, after a tag at the end of a line, or
#     a whole line of prose inside a multi-line text block
#   - string props: title, subtitle, placeholder, aria-label, label, desc,
#     caption, emptyText, hint, alt, as ="..." or ={"..."} or ={`...`}, and the
#     same names as object keys (label: "...")
#   - toast("..."), toast.error("..."), toast.success("...") and the like
# Expressions ({T.title}) are not words. Comments are skipped.
#
# It is a heuristic over lines, not a parser. KNOWN BLIND SPOTS:
#   - one and two word labels ("Max", "Not now"). Measured at sprint 2's
#     review: counting them raises 62 findings to 212, most of them button
#     names and table headings, so they are left out until the long sentences
#     are gone. Sprint 7 decides whether fail mode includes them.
#   - words built in code, and strings inside expressions
#     ({ok ? "Done here now" : x}), function arguments (purpose="..." is a
#     prop it does not list), thrown errors and alert calls
#     (onHandleAlert("..."), new Error("..."))
#   - a prose line that contains a quote, bracket or semicolon
#   - a string or prop that spans lines
#   - comment detection: "/*" inside a "..." or `...` string on the same line
#     is skipped, but one inside a '...' string or a multi-line template still
#     opens a comment and hides what follows until "*/"; "//" after a space
#     inside a string truncates that line
# It can also flag a rare line of code that reads like prose. Both are acceptable
# for a count that has to go down; neither would be for a type check.
#
# MODES
# Warn (default): prints the count per file and exits 0 while the count is at
# or below BASELINE, and exits 1 above it, so the count can only go down.
# Sprint 2 added it with 62 findings left, mostly in screens other sprints
# rebuild (connect, device page, History, Faucet, Bridge). Lower BASELINE in
# the same change that moves sentences into src/copy; never raise it.
# Fail: `--fail` or INLINE_COPY_MODE=fail exits 1 when anything is found.
# Sprint 4 moved eight from the connect flow into src/copy/setupReview.ts: 54.
# Any other INLINE_COPY_MODE value exits 2 rather than quietly warning.
# Sprint 7 (story A2 part 2) flips "guards" to fail mode.
# `--list` prints every finding with its line.
#
# Bash 3.2 compatible (scripts/check-bash32.sh): no mapfile, no associative
# arrays. The scanning is POSIX awk, which macOS ships.
set -uo pipefail

BASELINE=54

cd "$(dirname "$0")/.."

mode="${INLINE_COPY_MODE:-warn}"
case "$mode" in
  warn|fail) ;;
  *) echo "check-inline-copy: INLINE_COPY_MODE must be warn or fail, not '$mode'" >&2; exit 2 ;;
esac
list=0
for arg in "$@"; do
  case "$arg" in
    --fail) mode="fail" ;;
    --warn) mode="warn" ;;
    --list) list=1 ;;
    *) echo "check-inline-copy: unknown option $arg" >&2; exit 2 ;;
  esac
done

files=()
while IFS= read -r __line; do
  [ -n "$__line" ] && files+=("$__line")
done < <(
  find src/pages src/features src/components -type f \( -name '*.tsx' -o -name '*.ts' \) 2>/dev/null \
    | grep -v '\.test\.ts' | grep -v '\.test\.tsx' | sort
)

if [ ${#files[@]} -eq 0 ]; then
  echo "check-inline-copy: no screens to scan"
  exit 0
fi

findings=$(awk '
function words(t,   n, i, a, c) {
  gsub(/\{[^{}]*\}/, " ", t)
  n = split(t, a, /[ \t]+/)
  c = 0
  for (i = 1; i <= n; i++) if (a[i] ~ /[A-Za-z]/) c++
  return c
}
function report(text) {
  gsub(/^[ \t]+|[ \t]+$/, "", text)
  print FILENAME ":" FNR ": " text
}
# Is position p of s inside a "..." or `...` string opened earlier on the line?
# Single quotes are not counted: an apostrophe in JSX text (as in dont) would
# otherwise make every comment after it look like string content.
function in_string(s, p,   pre, d, b) {
  pre = substr(s, 1, p - 1)
  d = gsub(/"/, "\"", pre)
  b = gsub(/`/, "`", pre)
  return (d % 2 == 1) || (b % 2 == 1)
}
function codeish(t) {
  return t ~ /=|;|&&|\|\||=>| \? | : |\?\?/
}
# An object key line ("time: b.time as X,") or a list of names ("a, b, c,").
function codeline(t) {
  return (t ~ /^[A-Za-z_][A-Za-z0-9_]*:/ && t ~ /,$/) || t ~ /^([A-Za-z_][A-Za-z0-9_]*, *)+[A-Za-z_]*,?$/
}
FNR == 1 { in_block = 0 }
{
  line = $0; out = ""
  # Strip block comments, including JSX {/* ... */}, across lines.
  while (length(line) > 0) {
    if (in_block) {
      p = index(line, "*/")
      if (p == 0) { line = ""; break }
      line = substr(line, p + 2); in_block = 0; continue
    }
    p = index(line, "/*")
    if (p == 0) { out = out line; line = ""; break }
    # "/*" inside a string ("src/*.ts") is not a comment. Treating it as one
    # hid the rest of the file from the scan.
    if (in_string(out line, length(out) + p)) {
      out = out substr(line, 1, p + 1); line = substr(line, p + 2); continue
    }
    out = out substr(line, 1, p - 1); line = substr(line, p + 2); in_block = 1
  }
  # Strip line comments (not the // inside a URL, which follows a colon).
  if (match(out, /(^|[ \t])\/\/.*/)) out = substr(out, 1, RSTART)
  if (out ~ /^[ \t]*$/) next

  # 1. String props and object keys.
  rest = out
  while (match(rest, /(title|subtitle|placeholder|aria-label|label|desc|caption|emptyText|hint|alt)(=| *: *)(\{?"[^"]*"\}?|\{`[^`]*`\})/)) {
    m = substr(rest, RSTART, RLENGTH)
    rest = substr(rest, RSTART + RLENGTH)
    v = m
    sub(/^[A-Za-z-]+(=| *: *)\{?["`]/, "", v)
    sub(/["`]\}?$/, "", v)
    gsub(/\$\{[^}]*\}/, " ", v)
    if (words(v) >= 3) report(m)
  }

  # 1b. Toasts: toast("..."), toast.error("..."), toast.success(`...`).
  rest = out
  while (match(rest, /toast(\.[a-z]+)?\( *("[^"]*"|`[^`]*`)/)) {
    m = substr(rest, RSTART, RLENGTH)
    rest = substr(rest, RSTART + RLENGTH)
    v = m
    sub(/^toast(\.[a-z]+)?\( *["`]/, "", v)
    sub(/["`]$/, "", v)
    gsub(/\$\{[^}]*\}/, " ", v)
    if (words(v) >= 3) report(m)
  }

  # 2. JSX text between tags on one line: >text<
  rest = out
  while (match(rest, /[^=]>[^<>]*</)) {
    seg = substr(rest, RSTART + 2, RLENGTH - 3)
    rest = substr(rest, RSTART + RLENGTH - 1)
    if (!codeish(seg) && words(seg) >= 3) report(seg)
  }

  # 3. JSX text that starts after a tag and runs to the end of the line.
  if (match(out, /[^=]>[^<>]*$/)) {
    seg = substr(out, RSTART + 2)
    if (seg !~ /["`(),]$/ && !codeish(seg) && words(seg) >= 3) report(seg)
  }

  # 4. A whole line of prose: the middle of a multi-line text block.
  t = out
  gsub(/^[ \t]+/, "", t)
  if (t ~ /^[A-Za-z]/ && t !~ /[<>"`();]/ && !codeish(t) && !codeline(t) &&
      t !~ /^(import|export|return|const|let|var|type|interface|function|if|else|case|default|await|async|throw|new|typeof|extends|from|class)[ \t]/ &&
      words(t) >= 3) report(t)
}
' "${files[@]}")

count=0
[ -n "$findings" ] && count=$(printf '%s\n' "$findings" | wc -l | tr -d ' ')

if [ "$count" -eq 0 ]; then
  echo "check-inline-copy: OK, no typed sentences in screens"
  exit 0
fi

if [ "$list" -eq 1 ]; then
  printf '%s\n' "$findings"
else
  printf '%s\n' "$findings" | sed 's/:[0-9]*: .*//' | sort | uniq -c | sort -rn | sed 's/^/  /'
fi

if [ "$mode" = "fail" ]; then
  echo "check-inline-copy: FAIL - $count typed sentences in screens. Move them to src/copy (--list shows each)." >&2
  exit 1
fi

if [ "$count" -gt "$BASELINE" ]; then
  echo "check-inline-copy: FAIL - $count typed sentences in screens, more than the $BASELINE allowed. Move the new ones to src/copy (--list shows each)." >&2
  exit 1
fi

echo "check-inline-copy: WARN - $count typed sentences in screens, at most $BASELINE allowed (warn mode until sprint 7; --list shows each)"
exit 0
