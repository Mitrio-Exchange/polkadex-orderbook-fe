import ts from "typescript";
import { describe, expect, it } from "vitest";

/*
  NO WORDS TYPED IN A SCREEN (story A2). scripts/check-inline-copy.sh reads lines and only reports
  three or more words, so "Clear all", "Not now" and words inside an expression passed it. This
  reads the syntax tree instead: any word between tags, any word a tag's child expression can
  produce, and any word in a prop a person reads or hears.

  Names of wallet products belong in config, and symbols such as "%" or "x" are not words.
*/
const SCREENS = import.meta.glob<string>(
  ["../{App.tsx,pages/**/*.tsx,features/**/*.tsx,components/**/*.tsx,ui/**/*.tsx,providers/**/*.tsx}", "!../**/*.test.tsx"],
  { query: "?raw", import: "default", eager: true }
);

const SPOKEN = new Set(["title", "subtitle", "aria-label", "aria-description", "placeholder", "label", "alt", "caption", "hint", "desc", "emptyText"]);
/** Props that take a list of column names. */
const LISTS = new Set(["headers", "items"]);
const isWord = (text: string) => /[A-Za-z]{2,}/.test(text);

const typedWords = (source: string): string[] => {
  const file = ts.createSourceFile("screen.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const add = (text: string) => { if (isWord(text)) found.push(text.replace(/\s+/g, " ").trim()); };
  // The strings an expression can evaluate to. A call or a comparison is not text of its own.
  const produced = (node: ts.Expression): void => {
    if (ts.isStringLiteralLike(node)) add(node.text);
    else if (ts.isTemplateExpression(node)) add([node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join(" "));
    else if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) produced(node.expression);
    else if (ts.isConditionalExpression(node)) { produced(node.whenTrue); produced(node.whenFalse); }
    else if (ts.isBinaryExpression(node)) {
      const kind = node.operatorToken.kind;
      if (kind === ts.SyntaxKind.AmpersandAmpersandToken) produced(node.right);
      else if ([ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.PlusToken].includes(kind)) {
        produced(node.left); produced(node.right);
      }
    }
  };
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) add(node.text);
    if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) produced(node.expression);
    if (ts.isJsxAttribute(node) && SPOKEN.has(node.name.getText()) && node.initializer) {
      if (ts.isStringLiteral(node.initializer)) add(node.initializer.text);
      else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) produced(node.initializer.expression);
    }
    if (ts.isJsxAttribute(node) && LISTS.has(node.name.getText()) && node.initializer && ts.isJsxExpression(node.initializer)
      && node.initializer.expression && ts.isArrayLiteralExpression(node.initializer.expression)) {
      node.initializer.expression.elements.forEach((e) => { if (!ts.isSpreadElement(e)) produced(e); });
    }
    // items={[{ value: "dark", label: "Dark" }]}: the same props as object keys.
    if (ts.isPropertyAssignment(node) && SPOKEN.has(node.name.getText().replace(/["']/g, ""))) produced(node.initializer);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
};

describe("the reader finds what the line scanner cannot", () => {
  it.each([
    ["<b>Clear all</b>", "Clear all"],
    ["<b>{open ? 'Hide' : names.show}</b>", "Hide"],
    ["<b>{label ?? 'Export CSV'}</b>", "Export CSV"],
    ["<b>{busy && 'Please wait'}</b>", "Please wait"],
    ["<b aria-label={`Close ${name}`} />", "Close"],
    ["<b aria-label={n > 0 ? `Notices, ${n}` : words.none} />", "Notices,"],
    ["<Row label=\"Appearance\" />", "Appearance"],
    ["<Pick items={[{ value: 'dark', label: 'Dark' }]} />", "Dark"],
    ["<Head items={[T.side, '~Price']} />", "~Price"],
    ["<Csv headers={[T.orderId, ...rest, 'Pair']} />", "Pair"],
  ])("%s", (jsx, word) => expect(typedWords(`const a = ${jsx};`)).toEqual([word]));

  it.each([...SPOKEN])("reads the %s prop as text, as a value and as an object key", (prop) => {
    expect(typedWords(`const a = <Row ${prop}="Close it" />;`)).toEqual(["Close it"]);
    expect(typedWords(`const a = <Row ${prop}={open ? "Close it" : T.open} />;`)).toEqual(["Close it"]);
    expect(typedWords(`const a = [{ "${prop}": "Close it" }];`)).toEqual(["Close it"]);
  });

  it.each([
    "<b>{T.clear}</b>",
    "<b>%</b>",
    "<b>x{count}</b>",
    "<b className=\"flex gap-2\" data-state=\"open\" />",
    "<b>{side === 'buy' ? T.buy : T.sell}</b>",
    "<b>{format('yyyy')}</b>",
    "<b id=\"amount\" type=\"button\" />",
  ])("leaves %s alone", (jsx) => expect(typedWords(`const a = ${jsx};`)).toEqual([]));
});

describe("screens read their words from src/copy", () => {
  it("finds the screens", () => expect(Object.keys(SCREENS).length).toBeGreaterThan(80));

  it.each(Object.entries(SCREENS))("%s", (_path, source) => expect(typedWords(source)).toEqual([]));
});

/*
  MODULES WHOSE WORDS MOVED TO THE DECKS. They work out which sentence applies and never write one,
  so any string of theirs with two words in it is a sentence in the wrong place.
*/
const WORDLESS = import.meta.glob<string>(
  ["../lib/notify/notificationLog.ts", "../lib/wallet/capacity.ts", "../lib/hyperbridge/rpcTransport.ts", "../core/constants/index.ts"],
  { query: "?raw", import: "default", eager: true }
);

const phrases = (source: string): string[] => {
  const file = ts.createSourceFile("module.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    const text = ts.isStringLiteralLike(node) ? node.text
      : ts.isTemplateExpression(node) ? [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join("0") : "";
    if (/[A-Za-z0-9] [A-Za-z]{2,}/.test(text) || /[a-z] [a-z]/i.test(text)) found.push(text);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
};

describe("modules that pick a sentence do not write one", () => {
  it("finds a phrase in a string and in a template, and leaves a name alone", () => {
    expect(phrases("const a = 'just now';")).toEqual(["just now"]);
    expect(phrases("const a = `${n}m ago`;")).toEqual(["0m ago"]);
    expect(phrases("const a = `${id}:${n}`; const b = 'anon';")).toEqual([]);
  });

  it("finds the modules", () => expect(Object.keys(WORDLESS)).toHaveLength(4));

  it.each(Object.entries(WORDLESS))("%s", (_path, source) => expect(phrases(source)).toEqual([]));
});
