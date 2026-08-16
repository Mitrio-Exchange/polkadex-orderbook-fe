#!/usr/bin/env bash
# The EVM wallet stack must stay inside the bridge chunk.
#
# WHY A GUARD (UX learnings 7.3a)
# `BridgeWalletProvider` is mounted inside the Bridge page rather than at the
# root, and Bridge and Swap are loaded with `lazy()` so they land in their own
# chunk. Both halves are required and neither is visible in review:
#
#   - Mounting it at the root boots WalletConnect core, the verify iframe, the
#     injected connector, EIP-6963 discovery and the Coinbase SDK on every page.
#   - Scoping the provider but importing the module statically achieves nothing,
#     because a static import lands in the shared bundle whether or not the
#     component renders.
#
# So one ordinary-looking `import { useAccount } from "wagmi"` in a shared
# component silently puts the whole stack back on the trading screen's critical
# path, and nothing fails - the app still works, it just starts slower for
# everyone. That is precisely the kind of regression a test cannot feel and a
# reviewer will not see.
set -euo pipefail

cd "$(dirname "$0")/.."

# Files allowed to reach for the EVM stack: the bridge feature and its config.
ALLOWED='^src/(components/bridge/|pages/Bridge\.tsx|pages/Swap\.tsx|config/wagmi\.ts|config/walletAuthPolicy)'

mapfile -t offenders < <(
  grep -rln 'from "wagmi"\|from "@web3modal\|@wagmi/core\|@wagmi/connectors' src \
    --include=*.ts --include=*.tsx 2>/dev/null \
  | grep -vE "$ALLOWED" \
  | grep -v '\.test\.' || true
)

if [ ${#offenders[@]} -gt 0 ]; then
  echo "check-bundle-scope: FAIL - the EVM wallet stack escaped the bridge chunk" >&2
  printf '  %s\n' "${offenders[@]}" >&2
  cat >&2 <<'EOF'

  These files are outside the lazily loaded bridge chunk, so importing wagmi
  or @web3modal there puts WalletConnect, the Coinbase SDK and EIP-6963
  discovery back into the main bundle - parsed on every page load, including
  the trading screen, which uses none of them.

  If the import is genuinely needed outside the bridge, widen ALLOWED here
  deliberately and say why. Do not widen it to make this pass.
EOF
  exit 1
fi

echo "check-bundle-scope: OK - the EVM stack is confined to the bridge chunk"
