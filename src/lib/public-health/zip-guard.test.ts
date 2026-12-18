import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { declaredUnzippedBytes } from "./zip-guard";

/** A minimal zip with one central-directory entry that claims `size` uncompressed bytes. */
function fakeZip(size: number): Uint8Array {
  const central = new Uint8Array(46 + 4);
  const cv = new DataView(central.buffer);
  cv.setUint32(0, 0x02014b50, true);
  cv.setUint32(24, size, true);
  cv.setUint16(28, 4, true); // name length
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(10, 1, true); // entries
  ev.setUint32(12, central.length, true);
  ev.setUint32(16, 0, true); // central directory offset
  const out = new Uint8Array(central.length + eocd.length);
  out.set(central, 0);
  out.set(eocd, central.length);
  return out;
}

describe("declaredUnzippedBytes", () => {
  it("reads the declared size from a crafted central directory", () => {
    expect(declaredUnzippedBytes(fakeZip(123_456_789))).toBe(123_456_789);
  });

  it("returns null for non-zip or truncated data", () => {
    expect(declaredUnzippedBytes(new Uint8Array(0))).toBeNull();
    expect(declaredUnzippedBytes(new TextEncoder().encode("a,b\n1,2\n".repeat(10)))).toBeNull();
    expect(declaredUnzippedBytes(fakeZip(10).subarray(0, 40))).toBeNull();
  });

  it("reports a small size for a real workbook", async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Sheet1").addRows([["Name"], ["Ada"]]);
    const buffer = new Uint8Array(await workbook.xlsx.writeBuffer());
    const size = declaredUnzippedBytes(buffer);
    expect(size).not.toBeNull();
    expect(size!).toBeGreaterThan(0);
    expect(size!).toBeLessThan(1_000_000);
  });
});
