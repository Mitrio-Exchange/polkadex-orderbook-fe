# Running DexiFi on your computer — a beginner's guide

This walks you through previewing the **DexiFi** order‑book app in your web browser,
running on your own Mac. No prior coding experience needed. Total time: about 10 minutes
(most of it waiting for one download step).

> You'll type a few commands into an app called **Terminal**. Commands are shown in
> grey boxes — you can copy each one and paste it in, then press **Return**.

---

## Step 1 — Install Node.js (one time only)

The app is built with a tool called **Node.js**. You only ever do this once.

1. Open **Terminal**: press `Cmd` + `Space`, type `Terminal`, press `Return`.
2. Check whether you already have Node by typing:

   ```
   node -v
   ```

   - If it prints something like `v20.11.0` (any v18 or higher), you're set — skip to Step 2.
   - If it says `command not found`, install Node: go to **https://nodejs.org**, download the
     **LTS** version, open the downloaded file, and click through the installer. Then close and
     reopen Terminal and run `node -v` again.

---

## Step 2 — Go to the project folder

The project lives inside your Google Drive. Copy‑paste this whole line into Terminal and press `Return`:

```
cd ~/Library/CloudStorage/GoogleDrive-ajeesh@polkadex.ee/"My Drive"/"Dev Projects"/mainnet/dexifi-orderbook
```

If it worked, Terminal won't say anything — it just moves you into the folder. You can confirm
you're in the right place with:

```
pwd
```

It should end in `.../mainnet/dexifi-orderbook`.

> **Google Drive tip:** make sure the folder has finished downloading to your Mac (in Finder, it
> should show a solid cloud/checkmark, not a "downloading" icon). If files are still "in the
> cloud," the next step can fail — just wait for Drive to finish syncing and try again.

---

## Step 3 — Download the building blocks (one time, ~2–5 min)

Type:

```
npm install
```

This fetches everything the app needs. You'll see a lot of text scroll by — that's normal.
It's done when you get your typing prompt back. A few yellow **warnings** are fine; you only
need to worry if it ends with red **`npm ERR!`** lines (see Troubleshooting below).

> You don't need any special flags — the project is already set up to install cleanly.

---

## Step 4 — Check your settings (usually nothing to do)

The project already includes a `.env` file with the **Polkadex testnet** endpoints filled in, so
live market data works out of the box. **You normally don't need to touch anything here.**

Optional, only if you want them:

- **`.env.example`** is a reference copy showing every available setting. Don't copy it over your
  existing `.env` — that would erase the working values.
- The cross‑chain **Bridge** shows a preview by default. To make it actually move funds, get a free
  project id from **https://cloud.walletconnect.com** and paste it into `.env` as
  `VITE_WALLETCONNECT_PROJECT_ID=...`. (Optional — skip it for a normal preview.)

---

## Step 5 — Start the app

Type:

```
npm run dev
```

After a moment it will print something like:

```
  ➜  Local:   http://localhost:3000/
```

Hold `Cmd` and click that link (or paste `http://localhost:3000` into your browser). **DexiFi
opens.** As long as Terminal stays open, the app keeps running and updates automatically if the
code changes.

- **To stop the app:** click the Terminal window and press `Ctrl` + `C`.
- **To start it again later:** repeat Step 2 (go to the folder) and Step 5 (`npm run dev`).

---

## Step 6 — (Optional) Make a shareable build

If you want the packaged version (what gets deployed to the web):

```
npm run build
```

This creates a `dist/` folder. To preview that packaged version locally:

```
npm run preview
```

To put it online with Cloudflare, see the separate **`CLOUDFLARE_DEPLOY.md`** in this folder.

---

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `command not found: node` (or `npm`) | Node isn't installed — do **Step 1**. Reopen Terminal after installing. |
| `npm install` ends with red `npm ERR!` | Make sure the Google Drive folder is fully downloaded (Step 2 tip), then run `npm install` again. |
| "Port 3000 is in use" | Something else is using that port. Stop it, or just use the address Terminal prints (it may pick a different port). |
| Page opens but no prices/markets | Check your internet connection — the app needs to reach the Polkadex testnet. |
| You see folders named `.bak_old_core` / `.bak_old_format` | Leftovers from an earlier step. Harmless — you can delete them in Finder. |
| The **Bridge** says "preview" / won't send | Expected until you add `VITE_WALLETCONNECT_PROJECT_ID` (Step 4). |

---

## Quick glossary

- **Terminal** — the Mac app where you type commands.
- **Node.js / npm** — the toolkit that runs the app and downloads its parts.
- **`npm install`** — downloads the building blocks (do once, and again only when the code's
  requirements change).
- **`npm run dev`** — starts a live local version you can open in your browser.
- **`npm run build`** — packages the app for putting online.
- **`.env`** — a settings file holding the addresses the app talks to (already filled in for you).
