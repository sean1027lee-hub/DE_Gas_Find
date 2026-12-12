import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { columnIndex, decodeXml, readXlsx } from "./xlsx-reader.mjs";

function xlsx({ sheets, shared = [], date1904 = false }) {
  const files = {
    "[Content_Types].xml": strToU8("<Types/>"),
    "xl/workbook.xml": strToU8(
      `<workbook xmlns:r="r">${date1904 ? '<workbookPr date1904="1"/>' : ""}<sheets>${sheets
        .map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("")}</sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
    ),
    "xl/sharedStrings.xml": strToU8(`<sst>${shared.map((s) => `<si>${s}</si>`).join("")}</sst>`),
  };
  sheets.forEach((s, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(`<worksheet><sheetData>${s.xml}</sheetData></worksheet>`)));
  return Buffer.from(zipSync(files));
}

describe("helpers", () => {
  it("decodes XML entities", () => {
    expect(decodeXml("a &amp; b &lt;c&gt; &quot;d&quot; &#228; &#x20AC;")).toBe('a & b <c> "d" ä €');
  });
  it("maps column letters", () => {
    expect(columnIndex("A1")).toBe(1);
    expect(columnIndex("Z9")).toBe(26);
    expect(columnIndex("AB12")).toBe(28);
  });
});

describe("readXlsx", () => {
  it("reads shared, rich, inline and formula strings, numbers, booleans; skips errors and empties", () => {
    const wb = readXlsx(
      xlsx({
        shared: ["<t>DE_price_with_tax_euro95</t>", "<r><t>Rich </t></r><r><t xml:space=\"preserve\">text</t></r>", "<t>A &amp; B</t>"],
        sheets: [
          {
            name: "Prices &amp; taxes",
            xml:
              '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' +
              '<row r="3"><c r="A3"><v>45000</v></c><c r="C3"><f>1+1</f><v>1659.5</v></c><c r="D3" t="b"><v>1</v></c>' +
              '<c r="E3" t="e"><v>#N/A</v></c><c r="F3" t="inlineStr"><is><t>inline</t></is></c><c r="G3" t="str"><f>A1</f><v>calc</v></c><c r="H3"/></row>',
          },
        ],
      }),
    );
    const [ws] = wb.worksheets;
    expect(ws.name).toBe("Prices & taxes");
    expect(ws.rowCount).toBe(3);
    expect(ws.columnCount).toBe(7);
    const v = (r, c) => ws.getRow(r).getCell(c).value;
    expect([v(1, 1), v(1, 2), v(1, 3)]).toEqual(["DE_price_with_tax_euro95", "Rich text", "A & B"]);
    expect([v(3, 1), v(3, 2), v(3, 3), v(3, 4), v(3, 5), v(3, 6), v(3, 7), v(3, 8)]).toEqual([45000, null, 1659.5, true, null, "inline", "calc", null]);
    expect(v(2, 1)).toBeNull();
    expect(v(99, 99)).toBeNull();
  });

  it("keeps sheet order and shifts 1904-based dates", () => {
    const wb = readXlsx(
      xlsx({ date1904: true, sheets: [{ name: "One", xml: '<row r="1"><c r="A1"><v>43538</v></c><c r="B1"><v>1.5</v></c></row>' }, { name: "Two", xml: "" }] }),
    );
    expect(wb.worksheets.map((w) => w.name)).toEqual(["One", "Two"]);
    expect(wb.worksheets[0].getRow(1).getCell(1).value).toBe(45000);
    expect(wb.worksheets[0].getRow(1).getCell(2).value).toBe(1.5);
  });

  it("rejects files that are not xlsx", () => {
    expect(() => readXlsx(Buffer.from(zipSync({ "a.txt": strToU8("x") })))).toThrow(/not an xlsx/);
  });
});
