#!/usr/bin/env bash
# The guards must run on macOS's bash, which is 3.2.57 from 2007.
#
# WHY THIS EXISTS
# `preflight` reported dashes, bundle and docpaths as FAILING on a clean tree.
# All three passed when run individually on Linux. The cause was `mapfile`,
# which arrived in bash 4.0 and does not exist on macOS. Apple has shipped 3.2
# since 2007 because bash 4 is GPLv3.
#
# The failure mode is the nasty part. `mapfile` was not a command, so the array
# was never assigned; `${#arr[@]}` under `set -u` then died with "unbound
# variable"; and the guard exited non-zero. It did not say "mapfile: command not
# found" anywhere the runner could see. A guard reporting FAILURE on a healthy
# repo is worse than one reporting success on a sick one - it trains people to
# ignore the output, and the next real failure gets waved through with it.
#
# It survived because every environment that ran these scripts successfully had
# bash 5: the Linux sandbox they were written in, and CI. The one machine that
# matters - the developer's Mac - was the only one that ran bash 3.2.
#
# WHAT IS CHECKED
# Only constructs that are silently absent or differently-behaved in 3.2. This
# is not a general shellcheck; it is the specific list that has bitten here or
# is known to bite the same way.
set -uo pipefail

cd "$(dirname "$0")/.."

# Portable read loop, for the same reason this file exists.
files=()
while IFS= read -r __line; do
  [ -n "$__line" ] && files+=("$__line")
done < <(
  {
    git ls-files 'scripts/*.sh' 2>/dev/null
    git ls-files --others --exclude-standard 'scripts/*.sh' 2>/dev/null
  } | sort -u || true
)

if [ ${#files[@]} -eq 0 ]; then
  echo "check-bash32: no scripts to scan"
  exit 0
fi

fail=0
report() { # file line construct explanation
  echo "check-bash32: FAIL - $1:$2 uses '$3'" >&2
  echo "    $4" >&2
  fail=1
}

for f in "${files[@]}"; do
  # This file names every construct it bans, so scanning it finds itself.
  # Skipping it is the same self-exemption check-dashes.sh refuses to make, but
  # the situations differ: that guard can build its pattern from bytes and stay
  # honest. A list of NAMES cannot be spelled any other way.
  [ "$f" = "scripts/check-bash32.sh" ] && continue

  while IFS=: read -r line _; do
    [ -n "$line" ] && report "$f" "$line" "mapfile" \
      "bash 4.0+. Use: arr=(); while IFS= read -r l; do arr+=(\"\$l\"); done < <(cmd)"
  done < <(grep -n '^[[:space:]]*mapfile ' "$f" 2>/dev/null || true)

  while IFS=: read -r line _; do
    [ -n "$line" ] && report "$f" "$line" "readarray" \
      "bash 4.0+, synonym for mapfile. Use the read loop above."
  done < <(grep -n '^[[:space:]]*readarray ' "$f" 2>/dev/null || true)

  while IFS=: read -r line _; do
    [ -n "$line" ] && report "$f" "$line" "declare -A" \
      "Associative arrays are bash 4.0+. Use parallel arrays or a case statement."
  done < <(grep -n 'declare -A\|local -A' "$f" 2>/dev/null || true)

  while IFS=: read -r line _; do
    [ -n "$line" ] && report "$f" "$line" '${var^^} / ${var,,}' \
      "Case modification is bash 4.0+. Use tr '[:lower:]' '[:upper:]'."
  done < <(grep -nE '\$\{[A-Za-z_][A-Za-z0-9_]*(\^\^|,,)' "$f" 2>/dev/null || true)

  while IFS=: read -r line _; do
    [ -n "$line" ] && report "$f" "$line" "&>>" \
      "Append-both-streams is bash 4.0+. Use >>file 2>&1."
  done < <(grep -n '&>>' "$f" 2>/dev/null || true)
done

if [ "$fail" -ne 0 ]; then
  cat >&2 <<'EOF'

  These run fine on Linux and fail on macOS, which is the wrong way round: the
  sandbox and CI are bash 5, the developer machine is bash 3.2. Something that
  only breaks on the machine the work actually happens on will be found late.

  Check locally with:  /bin/bash --version
EOF
  exit 1
fi

echo "check-bash32: OK - no bash 4 only constructs in scripts/"
