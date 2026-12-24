# Orderbook release hosting

A release has one tag, one content identifier (CID) and one static directory. The two IPFS pins and the EC2 web root serve that directory. The operator keeps the previous release and both of its pins for rollback.

## Build and identify the release

1. Review the version in `package.json`, its entry in `CHANGELOG.md`, and the public network settings. Add a file named `release-profile.json` to this `deploy` directory and commit it before creating the release tag. Use the values confirmed by the venue operator for `NETWORK`, `VENUE_GENESIS_HASH`, `VENUE_RPC_URL`, `VENUE_GATEWAY_URL`, `VENUE_ID` and `VENUE_PALLET`. Check the native asset, any separate WebSocket or indexer URL and the chain settings against [the network configuration](../src/config/networkProfile.ts). Values are JSON strings. The supported public fields are listed in [the packager](../scripts/tagged-release.mjs).
2. Keep upstream proxy URLs empty and the faucet disabled. Every profile value is public. Keep server credentials in the server's secret store. Optional telemetry accepts a public browser DSN. Each browser endpoint needs the reviewed HTTPS or WSS URL. Ensure the nginx content policy permits the chosen origins.
3. After review, the release owner tags the clean commit with `v` followed by the package version. A beta of that version adds `-beta.` and a number, for example `v1.0.0-beta.1`: device setup then opens with a lower total limit. The **Tagged release** workflow checks out the tag twice on separate Ubuntu runners, installs the frozen dependency tree and builds with Node 22.23.5, Yarn 1.22.22 and Kubo 0.39.0. The [tool installer](../.github/actions/release-tools/action.yml) pins the Linux AMD64 archive by SHA-256. A PR uses a rehearsal tag and the checked-in offline testnet fixture.
4. Obtain `orderbook-release-candidate` from the successful tag run. Archive the artifact and workflow URL with the release record. It contains `site/`, `site.car`, `release.json`, `qualification.json` and the changelog. Check the **tag, commit, version, network, genesis, CID, profile hash and rehearsal flag** against the release approval. Production promotion uses a tag artifact with `rehearsal: false`. The qualification receipt identifies the two offline test peers and previous fixture CID.

To repeat a build, use two independent clean checkouts of the same tag with that toolchain, install with `yarn install --frozen-lockfile`, then run the packager in each. Supply a new output directory outside each checkout. Compare the directories on one machine.

```sh
node scripts/tagged-release.mjs pack "$TAG" "$BUNDLE"
node scripts/tagged-release.mjs compare "$BUNDLE" "$SECOND_BUNDLE"
```

The packager checks every asset, imports the site with fixed UnixFS options and exports its root as a CAR. The record is outside the site so recording the CID cannot change it.

## Prepare the two pins and EC2

Use two separately administered, reachable Kubo nodes with independent storage. Configure SSH aliases and pinned SSH host keys on the operator's EC2 account. Verify each node can serve the complete CID while access to the other is disabled. Retain the previous CAR, release record and pins on both nodes through the rollback window. Record the provider and peer ID for each.

```sh
CID=$(jq -er '.cid' "$BUNDLE/release.json")
ssh "$PIN_HOST_A" ipfs dag import --pin-roots=true < "$BUNDLE/site.car"
ssh "$PIN_HOST_B" ipfs dag import --pin-roots=true < "$BUNDLE/site.car"
ssh "$PIN_HOST_A" ipfs pin ls --type=recursive "$CID"
ssh "$PIN_HOST_B" ipfs pin ls --type=recursive "$CID"
```

Transfer the verified bundle to EC2. Keep the deployment account as the only writer and grant nginx read access. On Linux, stage and rename the finished directory on the same filesystem. Reuse an earlier staged CID only after verifying it. The switch command rehashes the directory on every invocation.

```sh
set -eu
export RELEASE_ROOT=/var/www/mm
mkdir -p "$RELEASE_ROOT/releases"
if [ ! -d "$RELEASE_ROOT/releases/$CID" ]; then
  stage=$(mktemp -d "$RELEASE_ROOT/releases/.stage-XXXXXX")
  cp -R "$BUNDLE/site/." "$stage/"
  chmod -R a+rX "$stage"
  mv -Tn "$stage" "$RELEASE_ROOT/releases/$CID"
fi
```

Configure the EC2 TLS virtual host for the stable wallet origin. Use the TLS settings and security header include from [the nginx example](nginx.conf.example), set its root to `/var/www/mm/current` and use [the static release locations](nginx-release-locations.conf) for all location blocks. Run `nginx -t` before reloading. The root and metadata revalidate on each load. Hashed assets are immutable, missing assets return 404, and existing trading links redirect into hash routes. Scope the DNSLink gateway to a dedicated HTTPS origin. Its virtual host and address or CNAME must already route to a DNSLink-capable gateway. The TXT record selects the CID.

See [Operations before beta](OPERATIONS.md) for monitoring, error retention, the verified fallback RPC and maintenance.

## Promote and roll back

Run the operator commands on EC2 with Kubo 0.39.0 and an initialized local repository, Python 3, OpenSSH and `dig`. Export the two pin aliases, `DNSLINK_DOMAIN`, `DNSLINK_NAMESERVERS` (all authoritative server names separated by spaces), the Cloudflare `CF_ZONE_ID` and `CF_DNS_TOKEN_FILE`. Use a mode-0600 file holding a zone-scoped DNS read/edit token. Keep one operator writer for the TXT record. The filesystem lock serializes switch requests on this host. Separate Cloudflare clients can race it.

Save the previous CID from `current` and its reviewed release record before promotion. On first deployment, both the release pointer and DNSLink record must be absent. An existing unmanaged web root or published DNSLink requires an operator-reviewed migration.

```sh
python3 deploy/switch-release.py "$CID"
node scripts/verify-release-host.mjs "$BUNDLE/release.json" "$EC2_ORIGIN/" "$PIN_A_ORIGIN/" "$PIN_B_ORIGIN/"
```

Use dedicated HTTPS origins with no trailing slash in those three variables. Verify the DNSLink origin too if it has a different hostname. The verifier checks the root document, the stamp and every asset against the independently obtained release record. Check legacy deep links, a lazy-loaded route and a missing asset. Run the browser and wallet checks in [the deployment qualification guide](../docs/IPFS.md).

The switch checks the staged bytes and both recursive pins, updates the Cloudflare TXT record, atomically replaces the EC2 symlink and waits for all configured authoritative nameservers to agree. DNS caches can retain the previous value until its TTL expires. After an interruption, inspect DNSLink and `current` and rerun the intended CID. Keep both versions available while DNS converges.

To roll back both pointers in one operation, run the same command with the recorded previous CID. Verify each origin against the **previous** release record and record its status after DNS propagation.

```sh
python3 deploy/switch-release.py "$PREVIOUS_CID"
```

## Compatibility evidence

| Surface | Automated evidence | Operator evidence for a live release |
| --- | --- | --- |
| Kubo 0.39.0 | Two isolated offline peers import the CAR, traverse all blocks and verify the stamp and assets. | Two independently operated pins, dedicated origins and loss of either host. |
| EC2 static nginx | The CI rehearsal serves the candidate, verifies every file, exercises a legacy link and a missing asset, then serves the previous fixture. | Repeat through the actual TLS endpoint and verify rollback against a retained release. |
| Cloudflare DNSLink | Adapter tests cover TXT create/update, ambiguous answers, stale records, write confirmation and authoritative convergence. The rehearsal uses local DNS state. | Record zone, authoritative answers, TTL, propagation time and gateway result for both CIDs. |
| Browser and wallet | Chrome static-route tests cover hash navigation, nested deployment and shared-gateway protection. | Check supported desktop and mobile wallets on the actual isolated HTTPS origins as tracked in #57. |

Keep the tag, commit, build URL, CID, operator date, previous CID, verified origins, pin peers and rollback result in the deployment record. Never include credentials. [Kubo CLI](https://docs.ipfs.tech/reference/kubo/cli/) and [Cloudflare record updates](https://developers.cloudflare.com/api/resources/dns/subresources/records/methods/edit/) describe the provider operations.
