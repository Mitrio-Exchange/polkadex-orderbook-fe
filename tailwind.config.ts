import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        "surface-2": "var(--surface-2)",
        border: "var(--border)",
        text: "var(--text)",
        muted: "var(--muted)",
        accent: "var(--accent)",
        "accent-2": "var(--accent-2)",
        /*
          Label colour for a filled accent surface. Exists because the answer
          flips between themes - black on the dark gold, white on the light one -
          and that is invisible to whoever picks the accent.
        */
        "on-accent": "var(--on-accent)",
        up: "var(--up)",
        down: "var(--down)",
      },
      borderRadius: { xl: "14px" },
      fontFamily: {
        sans: ["IBM Plex Sans", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      keyframes: {
        spin: { to: { transform: "rotate(360deg)" } },
        fade: { from: { opacity: "0", transform: "translateY(6px)" }, to: { opacity: "1", transform: "none" } },
        // docs/UX.md section 4: a sheet slides up in 200 ms.
        sheet: { from: { opacity: "0", transform: "translateY(24px)" }, to: { opacity: "1", transform: "none" } },
        // A number that changed flashes its direction for 400 ms.
        flashUp: { from: { color: "var(--up)" }, to: {} },
        flashDown: { from: { color: "var(--down)" }, to: {} },
      },
      animation: {
        fade: "fade .25s ease",
        sheet: "sheet .2s ease-out",
        "flash-up": "flashUp .4s ease-out",
        "flash-down": "flashDown .4s ease-out",
      },
    },
  },
  plugins: [],
} satisfies Config;
