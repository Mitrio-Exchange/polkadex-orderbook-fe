// What a LIGHT change may touch (docs/HANDOVER.md section 7, #409): words, styles, documents, images,
// and the markup and class names of a screen. Anything else makes the change at least NORMAL.
import { createRequire } from "node:module";

// The parser takes half a second to load, so it is loaded when there is a file to read.
let ts;
const loadParser = () => { ts ??= createRequire(import.meta.url)("typescript"); };

const LOOKS = /^src\/copy\/|^(?:docs|design|brand)\/|\.(?:md|txt|css|png|jpe?g|webp|avif|gif|svg|ico|pdf|woff2?)$/i;
/* Attributes that change how a thing looks or is read out. Any other one is logic: a limit, a handler, a link. */
const LOOK_PROPS = /^(?:className|style|id|title|alt|role|size|variant|full|width|height|rows|cols|colSpan|placeholder|aria-[a-z]+)$/;
/* Where words and plain parts come from. A part from anywhere else can have logic of its own. */
const LOOK_SOURCES = /^@\/ui$|^@\/copy\/|^@remixicon\/react$/;

/*
  The logic of a screen: all its code outside the markup, and inside the markup each attribute that is not
  a look, each expression that decides, calls or handles something, and each part that is not a plain one.
  Comments, spaces, words, plain values such as {T.title}, and class names are looks.
*/
function logicOf(path, text) {
  loadParser();
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = [];
  const plain = new Set();
  const imports = [];
  for (const node of file.statements.filter(ts.isImportDeclaration)) {
    const source = node.moduleSpecifier.text;
    if (node.importClause && LOOK_SOURCES.test(source)) for (const name of node.importClause.namedBindings?.elements ?? []) plain.add(name.name.text);
    else imports.push(node.getText(file).replace(/\s+/g, " "));
  }
  const some = (node, test) => test(node) || (ts.forEachChild(node, (child) => some(child, test) || undefined) ?? false);
  const acts = (node) => some(node, (n) => ts.isCallExpression(n) || ts.isConditionalExpression(n) || ts.isBinaryExpression(n) ||
    ts.isPrefixUnaryExpression(n) || ts.isFunctionLike(n) || ts.isNewExpression(n) || ts.isAwaitExpression(n) || ts.isTaggedTemplateExpression(n));
  // cn() joins class names and does nothing else.
  const callsMore = (node) => some(node, (n) => (ts.isCallExpression(n) && n.expression.getText(file) !== "cn") || ts.isNewExpression(n) ||
    ts.isTaggedTemplateExpression(n) || ts.isFunctionLike(n));
  const isMarkup = (node) => ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node);
  // What a node's children do not say: let or const, and the sign of a prefix.
  const flags = (node) => (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node) ? ts.tokenToString(node.operator)
    : ts.isVariableDeclarationList(node) ? String(node.flags & ts.NodeFlags.BlockScoped) : "");
  const print = (node) => {
    if (isMarkup(node)) { markup(node); return "<markup>"; }
    const parts = [];
    let leaf = true;
    ts.forEachChild(node, (child) => { leaf = false; parts.push(print(child)); });
    return leaf ? node.getText(file) : `${ts.SyntaxKind[node.kind]}${flags(node)}(${parts.join(" ")})`;
  };
  const markup = (node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(file);
      if (!/^[a-z]/.test(tag) && !plain.has(tag)) found.push(`part ${tag}`);
    }
    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(file), value = node.initializer;
      const look = LOOK_PROPS.test(name) && (!value || ts.isStringLiteral(value) || !(/^(?:className|style)$/.test(name) ? callsMore : acts)(value));
      if (!look) found.push(`${name}=${value ? print(value) : ""}`);
      return;
    }
    if (ts.isJsxSpreadAttribute(node)) { found.push(`...${print(node.expression)}`); return; }
    if (ts.isJsxExpression(node) && node.expression && acts(node.expression)) { found.push(print(node.expression)); return; }
    ts.forEachChild(node, markup);
  };
  const code = file.statements.filter((node) => !ts.isImportDeclaration(node));
  const outside = code.map(print).join("\n");
  const more = found.length > 0 || imports.length > 0 || code.some((node) => some(node, (n) => ts.isCallExpression(n) || ts.isConditionalExpression(n) ||
    ts.isIfStatement(n) || ts.isBinaryExpression(n) || ts.isAwaitExpression(n) || ts.isNewExpression(n) || ts.isThrowStatement(n) ||
    ts.isTaggedTemplateExpression(n) || ts.isIterationStatement(n, false)));
  return { all: [...imports.sort(), outside, ...found.sort()].join("\n"), more };
}

const sameLogic = (path, old, next) => {
  // A new screen is looks when it decides and calls nothing. One that goes takes its logic with it.
  if (old === null || next === null) return !logicOf(path, next ?? old ?? "").more;
  return logicOf(path, old).all === logicOf(path, next).all;
};

/** The files that are more than words and looks. `before` and `now` give a file's text, or null. */
export const beyondLight = (paths, before, now) => paths.filter((path) => !LOOKS.test(path) &&
  !(/^src\/.*\.tsx$/.test(path) && !/\.test\.tsx$/.test(path) && sameLogic(path, before(path), now(path))));
