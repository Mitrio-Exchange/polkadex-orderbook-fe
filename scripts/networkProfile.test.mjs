import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, test } from "node:test";
import { loadConfigFromFile } from "vite";

// Load the actual Vite entry point with no operator .env file or real services.
const root = process.cwd();
const fixture = realpathSync(mkdtempSync(join(tmpdir(), "orderbook-profile-")));
const configFile = fileURLToPath(new URL("../vite.config.ts", import.meta.url));
process.chdir(fixture);
after(() => { process.chdir(root); rmSync(fixture, { recursive: true }); });
const genesis = "0x3920bcb4960a1eef5580cd5367ff3f430eef052774f78468852f7b9cb39f8a3c";
const testGenesis = "0xf6e25502c425ac7995b8910fbc038813faa8d68277567cde98c61cc94ce02bf7";
const valid = {
  NETWORK: "mainnet", VENUE_GENESIS_HASH: genesis, VENUE_ID: "7", VENUE_PALLET: "Settlement",
  VENUE_GATEWAY_URL: "https://gateway.example.org", VENUE_RPC_URL: "wss://rpc.example.org",
  INDEXER_URL: "https://history.example.org/graphql",
};
async function build(overrides = {}, mode = "production") {
  const prior = process.env;
  process.env = { PATH: prior.PATH, HOME: prior.HOME, ...valid, ...overrides };
  try {
    const loaded = await loadConfigFromFile({command: "build", mode}, configFile, fixture, "silent");
    return JSON.parse(loaded.config.define.__MM_RUNTIME_CONFIG__);
  } finally { process.env = prior; }
}
test("mainnet selection supplies one coherent browser configuration", async () => {
  const config = await build();
  for (const [key, value] of Object.entries({...valid, VENUE_NATIVE_SYMBOL: "PDEX", VENUE_NATIVE_DECIMALS: "12"}))
    assert.equal(config[key], value, key);
});
test("legacy testnet builds keep their native units", async () => {
  const config = await build({NETWORK: "", VENUE_GENESIS_HASH: testGenesis});
  assert.equal(config.NETWORK, "testnet");
  assert.equal(config.VENUE_NATIVE_SYMBOL, "Unit");
});
for (const [key, value] of Object.entries({
  NETWORK: "typo", VENUE_GENESIS_HASH: testGenesis, VENUE_NATIVE_SYMBOL: "Unit",
  VENUE_NATIVE_DECIMALS: "10", VENUE_GATEWAY_URL: "https://127.0.0.7",
  VENUE_GATEWAY_WS_URL: "wss://[::1]", VENUE_RPC_URL: "wss://localhost.",
  VENUE_GATEWAY_UPSTREAM: "http://127.1", INDEXER_URL: "//localhost/graphql",
  SERVER_BASE_URL: "https://dev.localhost", ENABLE_FAUCET: "true", FAUCET_URL: "/faucet",
  ENABLE_DEV_ACCOUNTS: "true", VITE_VENUE_ID: "-1", VENUE_PALLET: "not a pallet",
})) {
  test("mainnet rejects " + key, async () =>
    assert.rejects(build({[key]: value}), new RegExp(key.replace(/^VITE_/, ""))));
}
test("mainnet mode refuses an explicit testnet selection", async () =>
  assert.rejects(build({NETWORK: "testnet", VENUE_GENESIS_HASH: testGenesis}, "mainnet"), /NETWORK/));
test("IPFS cannot bypass mainnet validation", async () =>
  assert.rejects(build({VENUE_GENESIS_HASH: testGenesis}, "ipfs"), /VENUE_GENESIS_HASH/));
test("testnet must never use mainnet genesis", async () =>
  assert.rejects(build({NETWORK: "testnet"}), /VENUE_GENESIS_HASH/));

test("public status and secondary RPC settings reach the browser on both networks", async () => {
  const extra = {STATUS_FEED_URL:"https://status.operator.exchange/site.json", VENUE_FALLBACK_RPC_URL:"wss://second.operator.exchange"};
  for (const settings of [{}, {NETWORK:"testnet", VENUE_GENESIS_HASH:testGenesis}]) {
    const values = await build({...settings,...extra});
    for (const [key,value] of Object.entries(extra)) assert.equal(values[key],value);
  }
});
for (const settings of [
  {STATUS_FEED_URL:"https://user@status.example.org/view"},
  {VENUE_FALLBACK_RPC_URL:"wss://backup.example.org/?key=fixture"},
  {VENUE_FALLBACK_RPC_URL:valid.VENUE_RPC_URL},
]) test("refuses unsafe or duplicate operations endpoints " + Object.keys(settings)[0], async () => {
  await assert.rejects(build(settings),new RegExp(Object.keys(settings)[0]));
});

test("Vite exposes only the explicitly declared browser configuration in every release mode",async()=>{
  const {resolveConfig}=await import("vite");
  const prior=process.env;
  try{
    process.env={PATH:prior.PATH,HOME:prior.HOME,...valid,VITE_UNREVIEWED_SETTING:"fixture-only"};
    for(const mode of ["mainnet","ipfs"]){
      const config=await resolveConfig({root:fixture,configFile,mode,logLevel:"silent"},"build");
      assert.equal(config.env.VITE_UNREVIEWED_SETTING,undefined);
      assert.equal(JSON.parse(config.define["import.meta.env.VITE_NETWORK"]),"mainnet");
    }
  } finally {process.env=prior;}
});

// The mainnet bridge (#414): its own settings, none of the test network's.
const bridge = {
  BRIDGE_ETHEREUM_USDT_CONTRACT: "0x1234567890123456789012345678901234567890",
  BRIDGE_ETHEREUM_RPC_URL: "https://one.example.org,https://two.example.org/v1",
  BRIDGE_DESTINATION_RPC_URL: "wss://chain.example.org",
};
const testnet = { NETWORK: "testnet", VENUE_GENESIS_HASH: testGenesis };
test("a mainnet build takes the bridge contract with its endpoints, or no contract", async () => {
  const config = await build(bridge);
  for (const [key, value] of Object.entries(bridge)) assert.equal(config[key], value, key);
  assert.equal((await build()).BRIDGE_ETHEREUM_USDT_CONTRACT, "");
});
for (const [name, value] of [
  ["not an address", "0x1234"], ["the empty address", "0x" + "0".repeat(40)], ["the test contract", "0x48224cdCa08DBEb1b388Ad1d408584C23e33DB3B"],
  ["a mistyped address", "0x620128E2B19193d6Bd244a3AC8D3bBa0541B19C4"], ["the coin itself", "0xdac17f958d2ee523a2206206994597c13d831ec7"], ["the host", "0x620128E2B19193d6Bd244a3AC8D3bBa0541B19c3"],
]) test("mainnet refuses as its bridge contract " + name, async () =>
  assert.rejects(build({ ...bridge, BRIDGE_ETHEREUM_USDT_CONTRACT: value }), /BRIDGE_ETHEREUM_USDT_CONTRACT/));
for (const key of ["BRIDGE_ETHEREUM_RPC_URL", "BRIDGE_DESTINATION_RPC_URL"]) {
  test("mainnet refuses a bridge contract without " + key, async () => assert.rejects(build({ ...bridge, [key]: "" }), new RegExp(key)));
}
for (const value of ["https://one.example.org,http://two.example.org", "https://user@one.example.org", "https://one.example.org/?key=x", "https://ethereum-sepolia-rpc.publicnode.com"]) {
  test("mainnet refuses the Ethereum endpoint " + value, async () => assert.rejects(build({ ...bridge, BRIDGE_ETHEREUM_RPC_URL: value }), /BRIDGE_ETHEREUM_RPC_URL/));
}
for (const value of ["wss://polkadex-testnet.polkadex.ee", "wss://one.example.org,wss://two.example.org"]) {
  test("mainnet refuses as this chain's endpoint for the bridge " + value, async () =>
    assert.rejects(build({ ...bridge, BRIDGE_DESTINATION_RPC_URL: value }), /BRIDGE_DESTINATION_RPC_URL/));
}
for (const key of ["BRIDGE_USDT_ADDRESS", "BRIDGE_USDT_HFT_ADDRESS", "BRIDGE_ISMP_HOST", "BRIDGE_WETH_HFT_ADDRESS"]) {
  test("mainnet refuses the test network's " + key, async () => assert.rejects(build({ ...bridge, [key]: "0x1234567890123456789012345678901234567890" }), new RegExp(key)));
}
test("mainnet refuses another name for this chain", async () => {
  await assert.rejects(build({ ...bridge, POLKADEX_STATE_MACHINE: "SUBSTRATE-TEST" }), /POLKADEX_STATE_MACHINE/);
  await build({ ...bridge, POLKADEX_STATE_MACHINE: "SUBSTRATE-PDEX" });
});
for (const key of ["BRIDGE_ETHEREUM_USDT_CONTRACT", "BRIDGE_ETHEREUM_RPC_URL"]) {
  test("a testnet build refuses the mainnet setting " + key, async () => assert.rejects(build({ ...testnet, [key]: bridge[key] }), new RegExp(key)));
}

test("a real build rejects private bytes copied from public assets", async () => {
  const { build: viteBuild } = await import("vite");
  const prior = process.env;
  const marker = "local-test-only-unsigned-marker";
  mkdirSync(join(fixture, "public"), { recursive: true });
  writeFileSync(join(fixture, "index.html"), "<html></html>");
  writeFileSync(join(fixture, "public", "sample.bin"), Buffer.from(marker));
  try {
    process.env = { PATH: prior.PATH, HOME: prior.HOME, ...valid, GATEWAY_SECRET: marker };
    await assert.rejects(viteBuild({ root: fixture, configFile, logLevel: "silent" }),
      error => /credential/i.test(error.message) && !error.message.includes(marker));
  } finally { process.env = prior; }
});

test("a real build checks a nested HTML entry from the configured Rollup input", async () => {
  const { build: viteBuild } = await import("vite");
  const prior = process.env;
  mkdirSync(join(fixture, "layout"), { recursive: true });
  const input = join(fixture, "layout", "index.html");
  writeFileSync(input, "<html></html>");
  try {
    process.env = { PATH: prior.PATH, HOME: prior.HOME, ...valid };
    await viteBuild({ root: fixture, configFile, publicDir: false, logLevel: "silent",
      build: { rollupOptions: { input }, outDir: join(fixture, "layout-out") } });
  } finally { process.env = prior; }
});
