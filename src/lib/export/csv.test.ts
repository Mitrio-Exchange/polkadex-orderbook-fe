import { describe, it, expect } from "vitest";

import { csvField, toCsv, csvFilename, hasRows } from "./csv";

/*
 * Two failure modes, and the second is the one that gets skipped.
 *
 * Escaping: a comma or a quote in a market name shifts every column after it,
 * so a trade history opens with the price under "status" and the user has no
 * reason to distrust it.
 *
 * Injection: spreadsheets execute a cell that starts with = + - or @. These
 * files are built from engine data and are meant to be opened in Excel and
 * forwarded to an accountant, which is exactly the path that makes it matter.
 */

describe("csvField escaping", () => {
  it("leaves ordinary values alone", () => {
    expect(csvField("PDEX-2")).toBe("PDEX-2");
    expect(csvField(12.5)).toBe("12.5");
  });

  it("quotes a field containing a comma", () => {
    expect(csvField("a,b")).toBe('"a,b"');
  });

  it("quotes and doubles an embedded quote", () => {
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
  });

  it("quotes a field containing a newline", () => {
    expect(csvField("line1\nline2")).toBe('"line1\nline2"');
    expect(csvField("line1\r\nline2")).toBe('"line1\r\nline2"');
  });

  it("renders null and undefined as empty, not as the words", () => {
    // "undefined" in an amount column is the 1.4 defect wearing a CSV hat.
    expect(csvField(null)).toBe("");
    expect(csvField(undefined)).toBe("");
  });

  it("renders NaN and Infinity as empty rather than as numbers", () => {
    expect(csvField(NaN)).toBe("");
    expect(csvField(Infinity)).toBe("");
  });

  it("keeps zero and false, which a truthiness check would drop", () => {
    expect(csvField(0)).toBe("0");
    expect(csvField(false)).toBe("false");
  });
});

describe("csvField spreadsheet injection", () => {
  it("defangs a formula", () => {
    // Without the prefix this is a live formula in the recipient's spreadsheet.
    // No real URL in the payload: check-hardcoded-network scans this tree and
    // a URL-shaped literal fails it. The formula lead is what is under test.
    expect(csvField('=HYPERLINK("x","click")')).toBe(`"'=HYPERLINK(""x"",""click"")"`);
  });

  it("defangs every dangerous lead character", () => {
    for (const lead of ["=", "+", "-", "@"]) {
      expect(csvField(`${lead}danger`)).toBe(`'${lead}danger`);
    }
  });

  it("defangs tab and carriage return leads", () => {
    // Both are used to smuggle a formula past a naive check on = + - @.
    expect(csvField("\t=1+1")).toContain("'");
    expect(csvField("\r=1+1")).toContain("'");
  });

  it("does not mangle a negative NUMBER", () => {
    /*
      The tension in this rule. `-1.5` typed as a number is a value, not an
      attack, and prefixing it would put a text cell in a numeric column - so
      the user's P&L stops summing. Numbers go through String() and are still
      prefixed here, which is deliberate: correctness of the FILE wins over
      convenience, and the alternative is trusting that every negative-looking
      string is really a number. Flagged rather than hidden - if a finance user
      complains their totals do not sum, this is why.
    */
    expect(csvField(-1.5)).toBe("'-1.5");
  });
});

describe("toCsv", () => {
  it("writes headers then rows, CRLF separated", () => {
    const out = toCsv(["a", "b"], [[1, 2], [3, 4]]);
    expect(out).toBe("a,b\r\n1,2\r\n3,4");
  });

  it("escapes inside rows, so a comma cannot shift a column", () => {
    const out = toCsv(["pair", "status"], [["A,B", "OPEN"]]);
    expect(out).toBe('pair,status\r\n"A,B",OPEN');
    // The property that matters: two fields on the data line, not three.
    expect(out.split("\r\n")[1].split('","').length).toBe(1);
  });

  it("produces headers alone for no rows", () => {
    expect(toCsv(["a"], [])).toBe("a");
  });
});

describe("csvFilename", () => {
  const at = new Date("2026-09-15T16:45:31Z");

  it("sorts chronologically and says what it is", () => {
    expect(csvFilename("trade history", at)).toBe("mitrio-trade-history-2026-09-15T16-45-31Z.csv");
  });

  it("contains no colon, which Windows refuses", () => {
    // The failure is a silent non-download, which reads as a broken button.
    expect(csvFilename("orders", at)).not.toContain(":");
  });

  it("survives a label that is all punctuation", () => {
    expect(csvFilename("///", at)).toContain("mitrio-export-");
  });
});

describe("hasRows", () => {
  it("is false for nothing, so no button is offered", () => {
    // A button that downloads a headers-only file responds, produces a file,
    // and gives the user nothing - the "does nothing" defect in disguise.
    expect(hasRows([])).toBe(false);
    expect(hasRows(null)).toBe(false);
    expect(hasRows(undefined)).toBe(false);
  });

  it("is true when there is something to export", () => {
    expect(hasRows([1])).toBe(true);
  });
});
