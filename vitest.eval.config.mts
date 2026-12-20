import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// The live assistant evaluation (npm run eval:ai). It is not part of `npm test`: it calls the real model.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./src/test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.eval.ts"],
    testTimeout: 900_000,
  },
});
