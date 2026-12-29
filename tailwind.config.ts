import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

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
        structure: "var(--structure)",
        attention: "var(--attention)",
        "on-attention": "var(--on-attention)",
        info: "var(--info)",
        accent: "var(--accent)",
        "accent-2": "var(--accent-2)",
        /*
          Label colour for a filled accent surface. Exists because the answer
          flips between themes - black on the dark gold, white on the light one -
          and that is invisible to whoever picks the accent.
        */
        "on-accent": "var(--on-accent)",
        "on-action": "var(--on-action)",
        /* Prices, sides and changes. The red-means-up setting swaps them. */
        "price-highlight": "var(--price-highlight)",
        up: "var(--up)",
        down: "var(--down)",
        /* Done and failed. Nothing swaps them. */
        success: "var(--success)",
        failure: "var(--failure)",
      },
      backgroundColor: {
        up: "var(--up-fill)",
        down: "var(--down-fill)",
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
      },
      animation: {
        fade: "fade .25s ease",
        sheet: "sheet .2s ease-out",
      },
    },
  },
  plugins: [
    /*
      Tailwind cannot put an opacity into "var(--border)", so border-border/60 gave no rule and no
      warning. Without an opacity these return nothing and Tailwind's own class stands.
    */
    plugin(({ matchUtilities, theme }) => {
      const tint = (property: string) => (color: string, { modifier }: { modifier: string | null }) =>
        (modifier ? { [property]: `color-mix(in srgb, ${color} ${modifier}%, transparent)` } : null) as Record<string, string>;
      const values = Object.fromEntries(Object.entries(theme("colors") as Record<string, unknown>)
        .filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].startsWith("var(")));
      matchUtilities({ bg: tint("backgroundColor"), border: tint("borderColor") }, { values, modifiers: "any" });
    }),
  ],
} satisfies Config;
