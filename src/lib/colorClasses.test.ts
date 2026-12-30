// @vitest-environment node
import postcss from "postcss";
import tailwind from "tailwindcss";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import config from "../../tailwind.config";

/*
 * A colour written as "var(--border)" gives no rule at all for border-border/60: Tailwind cannot
 * put an opacity into it and says nothing. The line then took the colour of the text, white on the
 * dark theme, and the connection banner had no background.
 */
const SOURCES = import.meta.glob<string>(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true });
const NAMES = Object.keys(config.theme.extend.colors).sort((a, b) => b.length - a.length).join("|");
const TINTED = new RegExp(`\\b[a-z]+(?:-[trblxy])?-(?:${NAMES})/\\d+`, "g");
const used = [...new Set(Object.values(SOURCES).flatMap(source => source.match(TINTED) ?? []))].sort();

const rules = async (...classes: string[]) => (await postcss([
  tailwind({ ...config, content: [{ raw: classes.join(" ") }], corePlugins: { preflight: false } }),
]).process("@tailwind utilities", { from: undefined })).css;

describe("a colour with an opacity", () => {
  it("is looked for in the shipping code", () => {
    expect(used).toEqual(expect.arrayContaining(["bg-info/15", "bg-failure/12", "bg-success/12", "bg-attention/12", "border-border/60"]));
  });

  it("still supports the accent tint after the practice label switches to information", async () => {
    expect(await rules("bg-accent/15")).toContain("color-mix(in srgb, var(--accent) 15%, transparent)");
  });

  it("always gives a rule, mixed from the brand colour", async () => {
    for (const name of used) {
      const [, color, share] = name.match(new RegExp(`(${NAMES})/(\\d+)$`))!;
      expect(await rules(name), name).toContain(`color-mix(in srgb, var(--${color}) ${share}%, transparent)`);
    }
  });

  it("leaves a full colour as it was, for a browser that cannot mix", async () => {
    const plain = await rules("bg-failure", "border-border", "text-muted", "border-b", "bg-black/60");
    expect(plain).toMatch(/background-color: var\(--failure\)/);
    expect(plain).toMatch(/border-color: var\(--border\)/);
    expect(plain).toMatch(/border-bottom-width: 1px/);
    expect(plain).toMatch(/rgb\(0 0 0 \/ 0\.6\)/);
    expect(plain).not.toContain("color-mix");
  });
});

const css = ts.sys.readFile("src/index.css") ?? "";
const tokens = (selector: string) => {
  const at = css.indexOf(`\n${selector} {`);
  return Object.fromEntries([...css.slice(at, css.indexOf("\n}", at)).matchAll(/^\s*--([\w-]+):\s*(#[0-9a-f]{6});/gm)]
    .map(([, name, value]) => [name, [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16))]));
};
const light = (color: number[]) => {
  const [r, g, b] = color.map(c => c / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]) => {
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

describe.each([":root", '[data-theme="light"]'])("words on a tint in %s", theme => {
  // What stands behind the tint, and what WCAG AA asks: 4.5 for words, 3 for a large mark.
  it.each([
    ["../components/common/ConnectionBanner.tsx", "bg-failure/12", "bg", 4.5],
    ["../pages/Demo.tsx", "bg-info/15", "surface", 4.5],
    ["../features/simpleTrade/SimpleTrade.tsx", "bg-success/12", "surface", 3],
    ["../features/simpleTrade/SimpleTrade.tsx", "bg-attention/12", "surface", 3],
    ["../features/simpleTrade/SimpleTrade.tsx", "bg-failure/12", "surface", 3],
  ])("%s %s", (file, tint, behind, least) => {
    const color = tokens(theme);
    const [quoted] = SOURCES[file].match(new RegExp(`"[^"]*${tint}[^"]*"`)) ?? [];
    expect(quoted, `Missing ${tint} in ${file}`).toBeDefined();
    const text = quoted!.match(new RegExp(`text-(${NAMES})\\b(?!/)`))![1];
    const [, name, share] = tint.match(/^bg-(.+)\/(\d+)$/)!;
    const ground = color[name].map((c, i) => c * +share / 100 + color[behind][i] * (1 - +share / 100));
    expect(contrast(color[text], ground)).toBeGreaterThanOrEqual(least);
  });
});

describe.each([":root", '[data-theme="light"]'])("shared navigation and status colours in %s", theme => {
  it("uses the approved roles for progress, waiting and information", () => {
    const values = tokens(theme);
    expect(values.structure).toEqual([103, 69, 210]);
    expect(values.attention).toEqual([255, 165, 0]);
    expect(values.info).toEqual([20, 143, 232]);
    expect(config.theme.extend.colors).toMatchObject({
      structure: "var(--structure)", attention: "var(--attention)", info: "var(--info)",
    });
  });

  it("keeps the current label and active bar readable on the raised surface", () => {
    const values = tokens(theme);
    expect(contrast(values.text, values["surface-2"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(values.accent, values["surface-2"])).toBeGreaterThanOrEqual(3);
  });
});

it.each([":root", '[data-theme="light"]'])("uses a dark, readable unread count in %s", theme => {
  const values = tokens(theme);
  expect(values["on-attention"]).toEqual([6, 7, 10]);
  expect(contrast(values["on-attention"], values.attention)).toBeGreaterThanOrEqual(4.5);
  expect(config.theme.extend.colors).toHaveProperty("on-attention", "var(--on-attention)");
});

describe.each([":root", '[data-theme="light"]'])("primary button in %s", theme => {
  it("keeps a readable label and a contrasting focus line on each surface", () => {
    const values = tokens(theme);
    expect(contrast(values["on-accent"], values.accent)).toBeGreaterThanOrEqual(4.5);
    for (const ground of ["bg", "surface", "surface-2"]) {
      expect(contrast(values.text, values[ground])).toBeGreaterThanOrEqual(3);
    }
    expect(css).toContain("--focus: rgba(230, 0, 122, 0.2)");
  });
});

describe.each([":root", '[data-theme="light"]'])("trade and removal labels in %s", theme => {
  it("keeps at least 4.5:1 on both price settings and the fixed removal colour", () => {
    const values = tokens(theme);
    const reversed = tokens((theme === ":root" ? "" : theme) + '[data-updown="redup"]');
    const label = values["on-action"];
    expect(label).toEqual(theme === ":root" ? [6, 7, 10] : [255, 255, 255]);
    expect(config.theme.extend.colors).toHaveProperty("on-action", "var(--on-action)");
    // The general raised panel fails for light green. Test the actual price row instead.
    expect(config.theme.extend.colors).toHaveProperty("price-highlight", "var(--price-highlight)");
    expect(values["price-highlight"]).toEqual(theme === ":root" ? values["surface-2"] : values.bg);
    const styles = [values, reversed];
    for (const palette of styles) {
      for (const side of ["up", "down"]) {
        for (const surface of ["bg", "surface", "price-highlight"]) {
          expect(contrast(palette[side], values[surface])).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
    for (const background of [values["up-fill"], values["down-fill"], reversed["up-fill"], reversed["down-fill"], values.failure]) {
      expect(contrast(label, background)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

it("keeps figure and button roles separate when generating price utilities", async () => {
  for (const side of ["up", "down"]) {
    expect(await rules("text-" + side)).toContain("color: var(--" + side + ")");
    expect(await rules("bg-" + side)).toContain("background-color: var(--" + side + "-fill)");
  }
});

it("keeps the retired link and focus pink out of Simple trade", () => {
  const files = Object.keys(SOURCES).filter(name => name.startsWith("../features/simpleTrade/"));
  expect(files).toContain("../features/simpleTrade/SimpleTrade.tsx");
  expect(files.filter(name => SOURCES[name].includes("accent-2"))).toEqual([]);
});

it("keeps the old hover pink out of Markets and Advanced controls", () => {
  const files = Object.keys(SOURCES).filter(name =>
    name.startsWith("../components/trading/") || /^\.\.\/pages\/(Markets|Swap|Trade)\.tsx$/.test(name));
  expect(files).toEqual(expect.arrayContaining(["../pages/Trade.tsx", "../components/trading/OrderbookSide.tsx"]));
  expect(files.filter(name => SOURCES[name].includes("accent-2"))).toEqual([]);
});

it("gives both browser engines a violet sizing track and a contrasting thumb", () => {
  const sheet = postcss.parse(css);
  for (const pseudo of ["-webkit-slider-runnable-track", "-moz-range-track", "-webkit-slider-thumb", "-moz-range-thumb"]) {
    const thumb = pseudo.endsWith("thumb");
    const rules: Record<string, string> = {};
    sheet.walkRules(".order-share::" + pseudo, rule => {
      rule.walkDecls(declaration => { rules[declaration.prop] = declaration.value; });
    });
    expect.soft(rules.background, pseudo).toBe(thumb ? "var(--text)" : "var(--structure)");
    if (!thumb) expect.soft(rules.border).toContain("var(--muted)");
  }
  for (const name of [":root", '[data-theme="light"]']) {
    const values = tokens(name);
    expect(contrast(values.text, values.structure)).toBeGreaterThanOrEqual(3);
    expect(contrast(values.muted, values.surface)).toBeGreaterThanOrEqual(3);
  }
});

it("retires the second pink after moving the final links to theme text", async () => {
  expect.soft(Object.keys(SOURCES).filter(file => SOURCES[file].includes("accent-2"))).toEqual([]);
  expect.soft(css).not.toMatch(/--accent-2|#ea268e|#9f005f/i);
  expect.soft(config.theme.extend.colors).not.toHaveProperty("accent-2");
  const links = await rules("text-text", "text-accent-2", "hover:bg-accent-2");
  expect(links).toContain("color: var(--text)");
  expect(links).not.toContain("accent-2");
});
