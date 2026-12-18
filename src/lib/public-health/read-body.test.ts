import { describe, expect, it } from "vitest";
import { BodyTooLargeError, readBodyCapped } from "./read-body";

function streamOf(...chunks: number[][]): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream({
    pull(controller) {
      if (i < chunks.length) controller.enqueue(new Uint8Array(chunks[i++]));
      else controller.close();
    },
  });
}

describe("readBodyCapped", () => {
  it("joins chunks within the cap", async () => {
    const bytes = await readBodyCapped(streamOf([1, 2], [3]), 3);
    expect([...bytes]).toEqual([1, 2, 3]);
  });

  it("rejects as soon as the cap is exceeded", async () => {
    await expect(readBodyCapped(streamOf([1, 2], [3, 4]), 3)).rejects.toBeInstanceOf(BodyTooLargeError);
  });

  it("treats a missing body as empty", async () => {
    expect((await readBodyCapped(null, 10)).byteLength).toBe(0);
  });
});
