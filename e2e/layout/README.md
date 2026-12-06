# Browser layout checks

The fixture imports the shipping Header, Trade and stylesheet. Only data providers
and the trading body are replaced. It cannot submit a transaction and makes no
claim about live wallet or venue behavior. The test page is outside the production
entry point and is not included in a normal app build.

From the repository root after installing root and e2e dependencies:

```sh
set -a
. ./.env.example
set +a
node e2e/node_modules/@playwright/test/cli.js test --config e2e/layout.config.ts
```

Install Chromium with `npx --prefix e2e playwright install chromium` first. To use
an already-installed Chrome for a local run, set `E2E_BROWSER_CHANNEL=chrome`.
The Layout workflow runs these checks independently of live-chain tests.
