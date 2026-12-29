# Browser layout checks

The fixture imports the shipping Header, Trade and stylesheet. Only data providers
and the trading body are replaced. It cannot submit a transaction and makes no
claim about live wallet or venue behavior. The test page is outside the production
entry point and is not included in a normal app build.

Follow the [project browser policy](../README.md). For example, from the repository root:

```sh
node e2e/scripts/browser.mjs layout "phone controls remain reachable at 320px"
```

The complete Layout workflow runs on GitHub-hosted Actions independently of live-chain tests.
