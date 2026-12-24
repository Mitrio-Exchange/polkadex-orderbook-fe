import ts from "typescript";
import { describe, expect, it } from "vitest";

/*
  NO SENTENCE WITHOUT A READER (story A2). A sentence no screen reads still has to be checked,
  reworded and one day translated, and it hides which words a person can really meet.

  This asks the compiler what each `DECK.name` in the app points at, through aliases and unions,
  then lists every deck entry nothing points at. A test that reads an entry does not count.

  An entry is read when it is named, when a key of a known type can pick it, or when its object is
  handed over whole (an argument, a prop, a spread): then the compiler cannot say which entries
  are used, and this stays silent rather than guess. The same goes for a deck with a declared type:
  the type, not a screen, asks for its entries.
*/
const leaves = (checker: ts.TypeChecker, name: string, value: ts.Expression): [string, ts.Node][] => {
  const object = bare(value);
  if (!ts.isObjectLiteralExpression(object)) return [];
  return object.properties.flatMap((p): [string, ts.Node][] => {
    if (!p.name || ts.isComputedPropertyName(p.name)) return [];
    const path = `${name}.${p.name.text}`;
    const inner = ts.isPropertyAssignment(p) ? leaves(checker, path, p.initializer) : [];
    return inner.length ? inner : [[path, p]];
  });
};

const bare = (e: ts.Expression): ts.Expression =>
  ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isParenthesizedExpression(e) ? bare(e.expression) : e;

const unread = (program: ts.Program, isDeck: (file: string) => boolean, isApp: (file: string) => boolean): string[] => {
  const checker = program.getTypeChecker();
  const read = new Set<ts.Node>();
  const mark = (symbol: ts.Symbol | undefined): void => symbol?.declarations?.forEach((d) => read.add(d));
  const markAll = (type: ts.Type, seen = new Set<ts.Type>()): void => {
    if (seen.has(type)) return;
    seen.add(type);
    for (const property of type.getProperties()) {
      const own = property.valueDeclaration;
      if (!own || !isDeck(own.getSourceFile().fileName)) continue;
      mark(property);
      markAll(checker.getTypeOfSymbol(property), seen);
    }
  };
  /* An object used as a value of its own, not to reach one entry and not under another name. */
  const handedOver = (node: ts.Expression): boolean => {
    const { parent } = node;
    if (ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) return parent.expression !== node;
    if (ts.isAsExpression(parent) || ts.isSatisfiesExpression(parent) || ts.isParenthesizedExpression(parent) || ts.isConditionalExpression(parent)) return handedOver(parent);
    if (ts.isVariableDeclaration(parent)) return parent.initializer === node && parent.type !== undefined;
    return !ts.isImportSpecifier(parent) && !ts.isExportSpecifier(parent) && !ts.isTypeQueryNode(parent) && !ts.isBindingElement(parent);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node)) mark(checker.getSymbolAtLocation(node.name));
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const key = node.propertyName ?? node.name;
      /* `...rest` may hold any entry. */
      if (node.dotDotDotToken) markAll(checker.getTypeAtLocation(node.parent));
      else if (ts.isIdentifier(key)) mark(checker.getTypeAtLocation(node.parent).getProperty(key.text));
    }
    if (ts.isElementAccessExpression(node)) {
      /* Without a cast to a wider type, which would hide where the entries come from. */
      const object = checker.getTypeAtLocation(bare(node.expression));
      const key = checker.getTypeAtLocation(node.argumentExpression);
      const keys = key.isUnion() ? key.types : [key];
      if (keys.every((k) => k.isStringLiteral())) {
        for (const k of keys) {
          const picked = checker.getPropertyOfType(object, (k as ts.StringLiteralType).value);
          mark(picked);
          if (picked && handedOver(node)) markAll(checker.getTypeOfSymbol(picked));
        }
      } else markAll(object);
    }
    if ((ts.isIdentifier(node) && ts.isExpression(node)) || ts.isPropertyAccessExpression(node)) {
      const isName = ts.isPropertyAccessExpression(node.parent) && node.parent.name === node;
      const declares = "name" in node.parent && node.parent.name === node;
      if (!isName && !declares && handedOver(node)) markAll(checker.getTypeAtLocation(node));
    }
    if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return;
    ts.forEachChild(node, visit);
  };
  const files = program.getSourceFiles().filter((f) => !f.isDeclarationFile);
  for (const file of files) if (isApp(file.fileName)) visit(file);

  return files.filter((f) => isDeck(f.fileName)).flatMap((file) =>
    file.statements.filter(ts.isVariableStatement).flatMap((s) => s.declarationList.declarations).flatMap((d) =>
      ts.isIdentifier(d.name) && d.initializer && !d.type ? leaves(checker, d.name.text, d.initializer) : []
    ).filter(([, node]) => !read.has(node)).map(([path]) => path)
  );
};

const sample = (app: string): string[] => {
  const files: Record<string, string> = {
    "/deck.ts": `export const DECK = { one: "One", two: "Two", more: { three: "Three", four: (n: string) => n } } as const;
      export const OTHER = { one: "Uno" } as const;
      export const TYPED: Record<"five", string> = { five: "Five" };`,
    "/app.ts": `import { DECK, OTHER } from "./deck"; declare const yes: boolean; declare function show(...a: unknown[]): void;\n${app}`,
  };
  const host: ts.CompilerHost = {
    getSourceFile: (name, target) => (name in files ? ts.createSourceFile(name, files[name], target, true) : undefined),
    fileExists: (name) => name in files,
    readFile: (name) => files[name],
    getDefaultLibFileName: () => "/lib.d.ts",
    writeFile: () => undefined,
    getCurrentDirectory: () => "/",
    getCanonicalFileName: (name) => name,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
  };
  const program = ts.createProgram(["/app.ts", "/deck.ts"], { noLib: true, strict: true, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler }, host);
  return unread(program, (f) => f === "/deck.ts", () => true).filter((path) => !path.startsWith("OTHER."));
};

describe("the reader finds entries nothing points at", () => {
  it.each([
    ["show(DECK.one);", ["DECK.two", "DECK.more.three", "DECK.more.four"]],
    ["const T = DECK; show(T.one, T.more.three);", ["DECK.two", "DECK.more.four"]],
    ["const { one, more: { four } } = DECK; show(one, four);", ["DECK.two", "DECK.more.three"]],
    ["const T = yes ? DECK : OTHER; show(T.one);", ["DECK.two", "DECK.more.three", "DECK.more.four"]],
    ["declare const key: 'one' | 'two'; show(DECK[key]);", ["DECK.more.three", "DECK.more.four"]],
    ["declare const key: keyof typeof DECK.more; show(DECK.more[key]);", ["DECK.one", "DECK.two"]],
    ["declare const key: string; show((DECK.more as Record<string, unknown>)[key]);", ["DECK.one", "DECK.two"]],
    ["show(DECK.more);", ["DECK.one", "DECK.two"]],
    ["show(DECK);", []],
    ["const { one, ...rest } = DECK; show(one, rest);", []],
    ["show({ words: DECK });", []],
    ["type Words = typeof DECK; declare const w: Words; show(w.one);", ["DECK.two", "DECK.more.three", "DECK.more.four"]],
    ["show(OTHER.one);", ["DECK.one", "DECK.two", "DECK.more.three", "DECK.more.four"]],
  ])("%s", (app, missing) => expect(sample(app)).toEqual(missing));
});

describe("every sentence in src/copy has a reader", () => {
  it("in the app, not only in a test", { timeout: 120_000 }, () => {
    const root = process.cwd();
    const { config } = ts.readConfigFile(`${root}/tsconfig.json`, ts.sys.readFile);
    const { fileNames, options } = ts.parseJsonConfigFileContent(config, ts.sys, root);
    const isTest = (f: string) => /\.test\.tsx?$|\/src\/test\//.test(f);
    const program = ts.createProgram(fileNames.filter((f) => !isTest(f)), options);
    const isDeck = (f: string) => f.startsWith(`${root}/src/copy/`) && !isTest(f);
    expect(program.getSourceFiles().filter((f) => isDeck(f.fileName)).length).toBeGreaterThan(50);
    expect(unread(program, isDeck, (f) => f.startsWith(`${root}/src/`))).toEqual([]);
  });
});
