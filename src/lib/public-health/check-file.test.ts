import { describe, expect, it } from "vitest";
import { checkPublicFile } from "./check-file";
import { PUBLIC_MAX_FILE_BYTES } from "./limits";

describe("checkPublicFile", () => {
  it("accepts csv and xlsx within the limit, any case", () => {
    expect(checkPublicFile({ name: "a.csv", size: 10 })).toBeNull();
    expect(checkPublicFile({ name: "A.XLSX", size: PUBLIC_MAX_FILE_BYTES })).toBeNull();
  });

  it("rejects other types, old xls, empty and oversized files", () => {
    expect(checkPublicFile({ name: "a.pdf", size: 10 })).toMatch(/xlsx/);
    expect(checkPublicFile({ name: "a.xls", size: 10 })).toMatch(/Save As/);
    expect(checkPublicFile({ name: "a.csv", size: 0 })).toMatch(/empty/);
    expect(checkPublicFile({ name: "a.csv", size: PUBLIC_MAX_FILE_BYTES + 1 })).toMatch(/2 MB/);
  });
});
