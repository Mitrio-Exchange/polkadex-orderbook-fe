import { expect, type Locator } from "@playwright/test";

export async function checkPermissionLayout(list: Locator, width: number, text: number) {
  const cells = await list.locator("dt, dd").evaluateAll(elements => elements.map(el => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const split = [];
    while (walker.nextNode()) {
      for (const match of walker.currentNode.textContent!.matchAll(/\S+/g)) {
        // Exact numbers and identifiers may use multiple lines.
        if (/\d/.test(match[0])) continue;
        range.setStart(walker.currentNode, match.index!);
        range.setEnd(walker.currentNode, match.index! + match[0].length);
        if (range.getClientRects().length !== 1) split.push(match[0]);
      }
    }
    const { top, bottom, left, right } = el.getBoundingClientRect();
    return { tag: el.localName, top, bottom, left, right, split,
      size: parseFloat(getComputedStyle(el).fontSize),
      fits: el.clientWidth >= el.scrollWidth && el.clientHeight >= el.scrollHeight };
  }));
  expect(cells.map(c => c.tag).join(" ")).toBe("dt dd dt dd dt dd dt dd");
  expect.soft(cells.flatMap(c => c.split), "keep permission words intact").toEqual([]);
  for (const cell of cells) {
    expect(cell.size).toBeGreaterThanOrEqual(12 * text / 100);
    expect(cell.fits).toBe(true);
    expect(cell.left).toBeGreaterThanOrEqual(0);
    expect(cell.right).toBeLessThanOrEqual(width);
  }
  let previousBottom = -Infinity;
  for (let i = 0; i < cells.length; i += 2) {
    const label = cells[i];
    const value = cells[i + 1];
    const between = label.top - previousBottom;
    expect(between).toBeGreaterThan(0);
    if (Math.abs(label.top - value.top) < 1) {
      expect(value.left).toBeGreaterThan(label.right);
    } else {
      expect(value.left).toBeCloseTo(label.left, 0);
      expect(value.top).toBeGreaterThanOrEqual(label.bottom);
      expect(value.top - label.bottom, "closer to its own label").toBeLessThan(between);
    }
    previousBottom = Math.max(label.bottom, value.bottom);
  }
}
